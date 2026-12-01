import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessions } from "../../src/db/schema.js";
import { MINUTE_MS } from "../../src/lib/time.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour } from "../helpers/time.js";

const OVERLAP_MESSAGE = "You already have an active session during this time.";

let ownerToken: string;
let otherToken: string;
const createdSessionIds: string[] = [];

function publish(
	startsAt: Date,
	durationMinutes = 30,
	token: string = ownerToken,
) {
	return request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Overlap Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/overlap",
			description: "Temporary overlap test.",
		})
		.then((response) => {
			if (response.status === 201) {
				createdSessionIds.push(response.body.sessionId);
			}

			return response;
		});
}

async function publishOk(startsAt: Date, durationMinutes = 30) {
	const response = await publish(startsAt, durationMinutes);

	expect(response.status).toBe(201);
	return response.body.sessionId as string;
}

function update(sessionId: string, changes: Record<string, unknown>) {
	return request(app)
		.patch(`/api/sessions/${sessionId}`)
		.set("Authorization", `Bearer ${ownerToken}`)
		.send(changes);
}

function plusMinutes(date: Date, minutes: number) {
	return new Date(date.getTime() + minutes * MINUTE_MS);
}

beforeAll(async () => {
	[ownerToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterAll(async () => {
	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}
});

describe("publishing around an Active Session", () => {
	it("refuses a Session that starts inside another one", async () => {
		const tenOClock = futureQuarterHour(90, 10);
		await publishOk(tenOClock);

		const response = await publish(plusMinutes(tenOClock, 15));

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OVERLAP_MESSAGE });
	});

	it("refuses a Session that wraps around another one", async () => {
		const tenOClock = futureQuarterHour(91, 10);
		await publishOk(tenOClock);

		const response = await publish(plusMinutes(tenOClock, -15), 60);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OVERLAP_MESSAGE });
	});

	it("allows a Session right after another one", async () => {
		const tenOClock = futureQuarterHour(92, 10);
		await publishOk(tenOClock);

		const response = await publish(plusMinutes(tenOClock, 30));

		expect(response.status).toBe(201);
	});

	it("allows another Owner's Session at the same time", async () => {
		const tenOClock = futureQuarterHour(93, 10);
		await publishOk(tenOClock);

		const response = await publish(tenOClock, 30, otherToken);

		expect(response.status).toBe(201);
	});

	it.each(["cancelled", "completed"] as const)(
		"ignores a %s Session",
		async (status) => {
			const tenOClock = futureQuarterHour(status === "cancelled" ? 94 : 95, 10);
			const sessionId = await publishOk(tenOClock);
			await db
				.update(sessions)
				.set({ status })
				.where(eq(sessions.id, sessionId));

			const response = await publish(plusMinutes(tenOClock, 15));

			expect(response.status).toBe(201);
		},
	);

	it("lets exactly one of two overlapping parallel publishes succeed", async () => {
		const tenOClock = futureQuarterHour(96, 10);

		const responses = await Promise.all([
			publish(tenOClock),
			publish(plusMinutes(tenOClock, 15)),
		]);

		expect(responses.map((response) => response.status).sort()).toEqual([
			201, 409,
		]);
		expect(responses.find((response) => response.status === 409)?.body).toEqual(
			{ message: OVERLAP_MESSAGE },
		);
	});
});

describe("updating around an Active Session", () => {
	it("refuses moving a Session into another one", async () => {
		const tenOClock = futureQuarterHour(97, 10);
		await publishOk(tenOClock);
		const sessionId = await publishOk(futureQuarterHour(97, 14));

		const response = await update(sessionId, {
			startsAt: plusMinutes(tenOClock, 15).toISOString(),
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OVERLAP_MESSAGE });
	});

	it("refuses lengthening a Session into the next one", async () => {
		const tenOClock = futureQuarterHour(98, 10);
		const sessionId = await publishOk(tenOClock);
		await publishOk(plusMinutes(tenOClock, 30));

		const response = await update(sessionId, { durationMinutes: 45 });

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OVERLAP_MESSAGE });
	});

	it("never conflicts with the Session's own time", async () => {
		const tenOClock = futureQuarterHour(99, 10);
		const sessionId = await publishOk(tenOClock);

		const sameTime = await update(sessionId, {
			startsAt: tenOClock.toISOString(),
			durationMinutes: 30,
		});
		const shifted = await update(sessionId, {
			startsAt: plusMinutes(tenOClock, 15).toISOString(),
			durationMinutes: 60,
		});

		expect(sameTime.status).toBe(200);
		expect(shifted.status).toBe(200);
		expect(shifted.body.startsAt).toBe(
			plusMinutes(tenOClock, 15).toISOString(),
		);
		expect(shifted.body.durationMinutes).toBe(60);
	});
});

describe("database overlap guard", () => {
	it("rejects an overlapping Active Session written past the Scheduling module", async () => {
		const tenOClock = futureQuarterHour(100, 10);
		const sessionId = await publishOk(tenOClock);
		const [existing] = await db
			.select()
			.from(sessions)
			.where(eq(sessions.id, sessionId));

		const write = db.insert(sessions).values({
			...existing!,
			id: undefined,
			startsAt: plusMinutes(tenOClock, 15),
			endsAt: plusMinutes(tenOClock, 45),
		});

		await expect(write).rejects.toMatchObject({
			cause: { code: "23P01" },
		});
	});

	it("rejects an end that does not match the start and duration", async () => {
		const tenOClock = futureQuarterHour(101, 10);
		const sessionId = await publishOk(tenOClock);

		const write = db
			.update(sessions)
			.set({ endsAt: plusMinutes(tenOClock, 45) })
			.where(eq(sessions.id, sessionId));

		await expect(write).rejects.toMatchObject({
			cause: { code: "23514" },
		});
	});
});
