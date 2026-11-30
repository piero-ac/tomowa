import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessionRequests, sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour } from "../helpers/time.js";

let ownerToken: string;
let requesterToken: string;
const createdSessionIds: string[] = [];

beforeAll(async () => {
	[ownerToken, requesterToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
	]);
});

afterAll(async () => {
	for (const id of createdSessionIds) {
		await db.delete(sessions).where(eq(sessions.id, id));
	}
});

async function waitForLockWaiters(count: number) {
	for (let attempt = 0; attempt < 100; attempt += 1) {
		const rows = await db.execute<{ waiting: number }>(
			sql`select count(*)::int as waiting from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`,
		);

		if ((rows[0]?.waiting ?? 0) >= count) {
			return;
		}

		await new Promise((resolve) => setTimeout(resolve, 20));
	}

	throw new Error(`Timed out waiting for ${count} lock waiter(s).`);
}

describe("start-time update racing an approval", () => {
	it("never leaves a booked Session at a new start time", async () => {
		const originalStartsAt = futureQuarterHour(43);
		const newStartsAt = futureQuarterHour(44);

		const sessionResponse = await request(app)
			.post("/api/sessions")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				title: "Update Approval Race",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: originalStartsAt.toISOString(),
				durationMinutes: 30,
				meetingLink: "https://example.test/update-approval-race",
				description: "Temporary update and approval race.",
			});

		expect(sessionResponse.status).toBe(201);

		const raceSessionId: string = sessionResponse.body.sessionId;
		createdSessionIds.push(raceSessionId);

		const requestResponse = await request(app)
			.post(`/api/sessions/${raceSessionId}/requests`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.send({ message: "Update approval race." });

		expect(requestResponse.status).toBe(201);

		const requestId: string = requestResponse.body.requestId;

		// Hold the Session Request row so the approval is mid-flight (it has
		// read the Session) when the update arrives.
		let releaseHold!: () => void;
		const holdReleased = new Promise<void>((resolve) => {
			releaseHold = resolve;
		});
		let holdAcquired!: () => void;
		const holdIsAcquired = new Promise<void>((resolve) => {
			holdAcquired = resolve;
		});

		const hold = db.transaction(async (tx) => {
			await tx
				.select({ id: sessionRequests.id })
				.from(sessionRequests)
				.where(eq(sessionRequests.id, requestId))
				.for("update");
			holdAcquired();
			await holdReleased;
		});

		await holdIsAcquired;

		const approval = request(app)
			.post(`/api/sessions/${raceSessionId}/requests/${requestId}/approve`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.then((response) => response);

		await waitForLockWaiters(1);

		const update = request(app)
			.patch(`/api/sessions/${raceSessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ startsAt: newStartsAt.toISOString() })
			.then((response) => response);

		await waitForLockWaiters(2);

		releaseHold();
		await hold;

		const [approvalResponse, updateResponse] = await Promise.all([
			approval,
			update,
		]);

		expect(approvalResponse.status).toBe(200);
		expect(updateResponse.status).toBe(409);

		const [storedSession] = await db
			.select({ status: sessions.status, startsAt: sessions.startsAt })
			.from(sessions)
			.where(eq(sessions.id, raceSessionId));

		expect(storedSession?.status).toBe("booked");
		expect(storedSession?.startsAt.toISOString()).toBe(
			originalStartsAt.toISOString(),
		);
	});
});
