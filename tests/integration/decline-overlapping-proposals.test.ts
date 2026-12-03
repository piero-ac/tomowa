import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import {
	availabilities,
	sessionRequests,
	sessions,
} from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { deleteOwnAvailability } from "../helpers/availability.js";
import { futureQuarterHour } from "../helpers/time.js";

// Proposals must fall within the 4-week Openings horizon. This file uses
// days 26 and 27 between 00:00 and 06:00 UTC.

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
const createdSessionIds: string[] = [];
const createdAvailabilityIds: string[] = [];

/** Every day of the week, all day, in the Owner's time zone. */
const allWeek = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
	weekday,
	startTime: "00:00",
	endTime: "24:00",
}));

async function createAvailability(token: string) {
	await deleteOwnAvailability(token);

	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send({
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/decline-overlapping",
			description: "Decline overlapping proposals test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 0,
			windows: allWeek,
		});

	expect(response.status).toBe(201);
	createdAvailabilityIds.push(response.body.availabilityId);
	return response.body.availabilityId as string;
}

async function proposeOk(
	token: string,
	availabilityId: string,
	startsAt: Date,
	durationMinutes = 30,
) {
	const response = await request(app)
		.post(`/api/availabilities/${availabilityId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({ startsAt: startsAt.toISOString(), durationMinutes });

	expect(response.status).toBe(201);
	return response.body.requestId as string;
}

async function publishOk(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Decline Overlapping Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/decline-overlapping",
			description: "Temporary decline overlapping proposals test.",
		});

	expect(response.status).toBe(201);
	createdSessionIds.push(response.body.sessionId);
	return response.body.sessionId as string;
}

async function requestStatus(requestId: string) {
	const [row] = await db
		.select({ status: sessionRequests.status })
		.from(sessionRequests)
		.where(eq(sessionRequests.id, requestId));

	return row?.status;
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterEach(async () => {
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(sessionRequests)
			.where(inArray(sessionRequests.availabilityId, createdAvailabilityIds));
	}

	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
		createdSessionIds.length = 0;
	}
});

afterAll(async () => {
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(sessions)
			.where(inArray(sessions.availabilityId, createdAvailabilityIds));
		await db
			.delete(availabilities)
			.where(inArray(availabilities.id, createdAvailabilityIds));
	}
});

describe("A new Commitment Declines the Owner's overlapping pending proposals", () => {
	it("publishing a Session over a pending proposal succeeds and Declines it", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const proposalId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(26, 1),
		);

		await publishOk(ownerToken, futureQuarterHour(26, 1, 15), 30);

		expect(await requestStatus(proposalId)).toBe("declined");
	});

	it("moving a Session onto a pending proposal's time Declines it", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const proposalId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(26, 3),
		);
		const sessionId = await publishOk(ownerToken, futureQuarterHour(26, 5));

		expect(await requestStatus(proposalId)).toBe("pending");

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ startsAt: futureQuarterHour(26, 2, 45).toISOString() });

		expect(response.status).toBe(200);
		expect(await requestStatus(proposalId)).toBe("declined");
	});

	it("approving a request on a published Session Declines the Owner's overlapping pending proposals", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const sessionStartsAt = futureQuarterHour(27, 1);
		const sessionId = await publishOk(ownerToken, sessionStartsAt, 60);
		const proposalId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(27, 4),
		);

		// Publishing already Declines overlapping proposals, so this one is moved
		// onto the Session's time directly, as if it had slipped in meanwhile.
		await db
			.update(sessionRequests)
			.set({ proposedStartsAt: futureQuarterHour(27, 1, 30) })
			.where(eq(sessionRequests.id, proposalId));

		const requested = await request(app)
			.post(`/api/sessions/${sessionId}/requests`)
			.set("Authorization", `Bearer ${otherToken}`)
			.send({});

		expect(requested.status).toBe(201);

		const approved = await request(app)
			.post(
				`/api/sessions/${sessionId}/requests/${requested.body.requestId}/approve`,
			)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send();

		expect(approved.status).toBe(200);
		expect(await requestStatus(proposalId)).toBe("declined");
	});

	it("leaves proposals that don't overlap, and other Owners' proposals, pending", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const otherOwnersAvailabilityId = await createAvailability(otherToken);
		const touchingId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(27, 3),
		);
		const laterId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(27, 5),
		);
		const otherOwnersId = await proposeOk(
			requesterToken,
			otherOwnersAvailabilityId,
			futureQuarterHour(27, 4),
		);

		await publishOk(ownerToken, futureQuarterHour(27, 3, 30), 60);

		expect(await requestStatus(touchingId)).toBe("pending");
		expect(await requestStatus(laterId)).toBe("pending");
		expect(await requestStatus(otherOwnersId)).toBe("pending");
	});
});
