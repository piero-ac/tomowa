import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessionRequests, sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour } from "../helpers/time.js";

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
const createdSessionIds: string[] = [];

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterEach(async () => {
	for (const id of createdSessionIds.splice(0)) {
		await db.delete(sessions).where(eq(sessions.id, id));
	}
});

async function publishSession(daysAhead: number) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title: "Cancel Session Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: futureQuarterHour(daysAhead).toISOString(),
			durationMinutes: 30,
			meetingLink: "https://example.test/cancel-session",
			description: "Temporary Cancel Session test.",
		});

	expect(response.status).toBe(201);

	const sessionId: string = response.body.sessionId;
	createdSessionIds.push(sessionId);

	return sessionId;
}

async function submitRequest(sessionId: string, token: string) {
	const response = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({ message: "Cancel Session test request." });

	expect(response.status).toBe(201);

	return response.body.requestId as string;
}

function cancelSession(sessionId: string, token = ownerToken) {
	return request(app)
		.delete(`/api/sessions/${sessionId}`)
		.set("Authorization", `Bearer ${token}`);
}

async function storedStatuses(sessionId: string) {
	const [session] = await db
		.select({ status: sessions.status })
		.from(sessions)
		.where(eq(sessions.id, sessionId));

	const requests = await db
		.select({ id: sessionRequests.id, status: sessionRequests.status })
		.from(sessionRequests)
		.where(eq(sessionRequests.sessionId, sessionId));

	return {
		sessionStatus: session?.status,
		requestStatuses: Object.fromEntries(
			requests.map((row) => [row.id, row.status]),
		),
	};
}

describe("Cancel Session", () => {
	it("cancels a booked Session and its Booking, leaving declined requests declined", async () => {
		const sessionId = await publishSession(61);
		const approvedId = await submitRequest(sessionId, requesterToken);
		const declinedId = await submitRequest(sessionId, otherToken);

		const approval = await request(app)
			.post(`/api/sessions/${sessionId}/requests/${approvedId}/approve`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(approval.status).toBe(200);

		const response = await cancelSession(sessionId);

		expect(response.status).toBe(204);
		expect(await storedStatuses(sessionId)).toEqual({
			sessionStatus: "cancelled",
			requestStatuses: {
				[approvedId]: "cancelled",
				[declinedId]: "declined",
			},
		});
	});

	it("keeps an open Session whose only request was cancelled, marking it cancelled", async () => {
		const sessionId = await publishSession(62);
		const requestId = await submitRequest(sessionId, requesterToken);

		const withdrawal = await request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/cancel`)
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(withdrawal.status).toBe(200);

		const response = await cancelSession(sessionId);

		expect(response.status).toBe(204);
		expect(await storedStatuses(sessionId)).toEqual({
			sessionStatus: "cancelled",
			requestStatuses: { [requestId]: "cancelled" },
		});
	});

	it("refuses to cancel an already cancelled Session", async () => {
		const sessionId = await publishSession(63);
		await submitRequest(sessionId, requesterToken);

		expect((await cancelSession(sessionId)).status).toBe(204);

		const response = await cancelSession(sessionId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Cancelled or completed sessions cannot be cancelled.",
		});
	});

	it("refuses to cancel a completed Session", async () => {
		const sessionId = await publishSession(64);

		await db
			.update(sessions)
			.set({ status: "completed" })
			.where(eq(sessions.id, sessionId));

		const response = await cancelSession(sessionId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Cancelled or completed sessions cannot be cancelled.",
		});
		expect((await storedStatuses(sessionId)).sessionStatus).toBe("completed");
	});

	it("returns 404 for an unknown Session", async () => {
		const response = await cancelSession(randomUUID());

		expect(response.status).toBe(404);
		expect(response.body).toEqual({ message: "Session not found." });
	});
});
