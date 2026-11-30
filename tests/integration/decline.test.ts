import { eq } from "drizzle-orm";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessionRequests, sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import {
	futureQuarterHour,
	pastQuarterHour,
	sessionTimes,
} from "../helpers/time.js";

let ownerToken: string;
let requesterToken: string;
const createdSessionIds: string[] = [];
let dayOffset = 50;

beforeAll(async () => {
	[ownerToken, requesterToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
	]);
});

afterEach(async () => {
	for (const id of createdSessionIds.splice(0)) {
		await db.delete(sessions).where(eq(sessions.id, id));
	}
});

async function sessionWithPendingRequest() {
	dayOffset += 1;

	const sessionResponse = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title: "Decline Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: futureQuarterHour(dayOffset).toISOString(),
			durationMinutes: 30,
			meetingLink: "https://example.test/decline",
			description: "Temporary decline test.",
		});

	expect(sessionResponse.status).toBe(201);

	const sessionId: string = sessionResponse.body.sessionId;
	createdSessionIds.push(sessionId);

	const requestResponse = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${requesterToken}`)
		.send({ message: "Please decline me." });

	expect(requestResponse.status).toBe(201);

	return { sessionId, requestId: requestResponse.body.requestId as string };
}

function decline(sessionId: string, requestId: string) {
	return request(app)
		.post(`/api/sessions/${sessionId}/requests/${requestId}/decline`)
		.set("Authorization", `Bearer ${ownerToken}`);
}

async function storedRequestStatus(requestId: string) {
	const [row] = await db
		.select({ status: sessionRequests.status })
		.from(sessionRequests)
		.where(eq(sessionRequests.id, requestId));

	return row?.status;
}

describe("Decline", () => {
	it("is refused once the Session has started", async () => {
		const { sessionId, requestId } = await sessionWithPendingRequest();

		await db
			.update(sessions)
			.set(sessionTimes(pastQuarterHour()))
			.where(eq(sessions.id, sessionId));

		const response = await decline(sessionId, requestId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: "Session has already started." });
		expect(await storedRequestStatus(requestId)).toBe("pending");
	});

	it("is refused when the Session is not open", async () => {
		const { sessionId, requestId } = await sessionWithPendingRequest();

		await db
			.update(sessions)
			.set({ status: "cancelled" })
			.where(eq(sessions.id, sessionId));

		const response = await decline(sessionId, requestId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: "Session is not open." });
		expect(await storedRequestStatus(requestId)).toBe("pending");
	});

	it("is refused when the Session Request is not pending", async () => {
		const { sessionId, requestId } = await sessionWithPendingRequest();

		const cancelResponse = await request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/cancel`)
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(cancelResponse.status).toBe(200);

		const response = await decline(sessionId, requestId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Only pending requests can be declined.",
		});
		expect(await storedRequestStatus(requestId)).toBe("cancelled");
	});

	it("racing approve of the same request leaves one consistent state", async () => {
		const { sessionId, requestId } = await sessionWithPendingRequest();

		const [approveResponse, declineResponse] = await Promise.all([
			request(app)
				.post(`/api/sessions/${sessionId}/requests/${requestId}/approve`)
				.set("Authorization", `Bearer ${ownerToken}`),
			decline(sessionId, requestId),
		]);

		expect([approveResponse.status, declineResponse.status].sort()).toEqual([
			200, 409,
		]);

		const [storedSession] = await db
			.select({ status: sessions.status })
			.from(sessions)
			.where(eq(sessions.id, sessionId));

		expect([
			{ sessionStatus: "booked", requestStatus: "approved" },
			{ sessionStatus: "open", requestStatus: "declined" },
		]).toContainEqual({
			sessionStatus: storedSession?.status,
			requestStatus: await storedRequestStatus(requestId),
		});
	});
});

describe("approve and Decline with an unknown Session Request id", () => {
	const unknownRequestId = "00000000-0000-4000-8000-000000000000";

	function respond(verb: string, sessionId: string, requestId: string) {
		return request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/${verb}`)
			.set("Authorization", `Bearer ${ownerToken}`);
	}

	it.each(["approve", "decline"])(
		"%s gives 404 on a booked Session",
		async (verb) => {
			const { sessionId, requestId } = await sessionWithPendingRequest();

			expect((await respond("approve", sessionId, requestId)).status).toBe(200);

			const response = await respond(verb, sessionId, unknownRequestId);

			expect(response.status).toBe(404);
			expect(response.body).toEqual({ message: "Session request not found." });
		},
	);

	it.each(["approve", "decline"])(
		"%s gives 404 on a started Session",
		async (verb) => {
			const { sessionId } = await sessionWithPendingRequest();

			await db
				.update(sessions)
				.set(sessionTimes(pastQuarterHour()))
				.where(eq(sessions.id, sessionId));

			const response = await respond(verb, sessionId, unknownRequestId);

			expect(response.status).toBe(404);
			expect(response.body).toEqual({ message: "Session request not found." });
		},
	);
});
