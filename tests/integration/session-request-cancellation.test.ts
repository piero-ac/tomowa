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
let otherToken: string;

const createdSessionIds: string[] = [];
let dayOffset = 50;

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

async function publishSession(title: string): Promise<string> {
	dayOffset += 1;

	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title,
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: futureQuarterHour(dayOffset).toISOString(),
			durationMinutes: 30,
			description: "Temporary cancellation test.",
		});

	if (response.status !== 201 || !response.body.sessionId) {
		throw new Error(`Test session creation failed: ${response.status}`);
	}

	createdSessionIds.push(response.body.sessionId);

	return response.body.sessionId;
}

async function submitRequest(sessionId: string, token: string) {
	const response = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({ message: "Cancellation test request." });

	if (response.status !== 201) {
		throw new Error(`Test request creation failed: ${response.status}`);
	}

	return response.body.requestId as string;
}

function approveRequest(sessionId: string, requestId: string) {
	return request(app)
		.post(`/api/sessions/${sessionId}/requests/${requestId}/approve`)
		.set("Authorization", `Bearer ${ownerToken}`);
}

function cancelRequest(sessionId: string, requestId: string, token: string) {
	return request(app)
		.post(`/api/sessions/${sessionId}/requests/${requestId}/cancel`)
		.set("Authorization", `Bearer ${token}`);
}

async function markSessionStarted(sessionId: string) {
	await db
		.update(sessions)
		.set(sessionTimes(pastQuarterHour()))
		.where(eq(sessions.id, sessionId));
}

async function storedSessionStatus(sessionId: string) {
	const [row] = await db
		.select({ status: sessions.status })
		.from(sessions)
		.where(eq(sessions.id, sessionId));

	return row?.status;
}

async function storedRequestStatus(requestId: string) {
	const [row] = await db
		.select({ status: sessionRequests.status })
		.from(sessionRequests)
		.where(eq(sessionRequests.id, requestId));

	return row?.status;
}

describe("Cancel Request", () => {
	it("cancels a pending request and leaves the Session unaffected", async () => {
		const sessionId = await publishSession("Cancel Request Test");
		const requestId = await submitRequest(sessionId, requesterToken);

		const response = await cancelRequest(sessionId, requestId, requesterToken);

		expect(response.status).toBe(200);
		expect(response.body.status).toBe("cancelled");
		expect(await storedRequestStatus(requestId)).toBe("cancelled");
		expect(await storedSessionStatus(sessionId)).toBe("open");
	});

	it("is refused once the Session has started", async () => {
		const sessionId = await publishSession("Started Cancel Request Test");
		const requestId = await submitRequest(sessionId, requesterToken);
		await markSessionStarted(sessionId);

		const response = await cancelRequest(sessionId, requestId, requesterToken);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Session has already started.",
		});
		expect(await storedRequestStatus(requestId)).toBe("pending");
	});
});

describe("Cancel Booking", () => {
	it("cancels the Booking and Reopens the Session, keeping declined requests declined", async () => {
		const sessionId = await publishSession("Cancel Booking Test");
		const partnerRequestId = await submitRequest(sessionId, requesterToken);
		const otherRequestId = await submitRequest(sessionId, otherToken);
		expect((await approveRequest(sessionId, partnerRequestId)).status).toBe(
			200,
		);

		const response = await cancelRequest(
			sessionId,
			partnerRequestId,
			requesterToken,
		);

		expect(response.status).toBe(200);
		expect(response.body.status).toBe("cancelled");
		expect(await storedRequestStatus(partnerRequestId)).toBe("cancelled");
		expect(await storedSessionStatus(sessionId)).toBe("open");
		expect(await storedRequestStatus(otherRequestId)).toBe("declined");
	});

	it("Reopens the Session without its Meeting Link, so the next Partner waits for a new one", async () => {
		const sessionId = await publishSession("Reopen Removes Link Test");
		const formerRequestId = await submitRequest(sessionId, requesterToken);
		expect((await approveRequest(sessionId, formerRequestId)).status).toBe(200);
		expect(
			(
				await request(app)
					.patch(`/api/sessions/${sessionId}`)
					.set("Authorization", `Bearer ${ownerToken}`)
					.send({ meetingLink: "https://example.test/reopen-removes-link" })
			).status,
		).toBe(200);

		expect(
			(await cancelRequest(sessionId, formerRequestId, requesterToken)).status,
		).toBe(200);

		const reopened = await request(app)
			.get(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(reopened.body.status).toBe("open");
		expect(reopened.body.meetingLink).toBeNull();

		const nextRequestId = await submitRequest(sessionId, otherToken);
		expect((await approveRequest(sessionId, nextRequestId)).status).toBe(200);

		for (const token of [ownerToken, otherToken]) {
			const booked = await request(app)
				.get("/api/me/sessions-booked")
				.query({ limit: 50 })
				.set("Authorization", `Bearer ${token}`);
			const booking = booked.body.items.find(
				(item: { sessionId: string }) => item.sessionId === sessionId,
			);
			expect(booking.meetingLink).toBeNull();
		}
	});

	it("is refused once the Session has started", async () => {
		const sessionId = await publishSession("Started Cancel Booking Test");
		const requestId = await submitRequest(sessionId, requesterToken);
		expect((await approveRequest(sessionId, requestId)).status).toBe(200);
		await markSessionStarted(sessionId);

		const response = await cancelRequest(sessionId, requestId, requesterToken);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Session has already started.",
		});
		expect(await storedRequestStatus(requestId)).toBe("approved");
		expect(await storedSessionStatus(sessionId)).toBe("booked");
	});
});

describe("cancel endpoint refusals", () => {
	it("forbids cancelling someone else's request", async () => {
		const sessionId = await publishSession("Forbidden Cancel Test");
		const requestId = await submitRequest(sessionId, requesterToken);

		const response = await cancelRequest(sessionId, requestId, otherToken);

		expect(response.status).toBe(403);
		expect(response.body).toEqual({
			message: "Only the requester can cancel this request.",
		});
		expect(await storedRequestStatus(requestId)).toBe("pending");
	});

	it("refuses a declined request", async () => {
		const sessionId = await publishSession("Declined Cancel Test");
		const requestId = await submitRequest(sessionId, requesterToken);
		const declineResponse = await request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/decline`)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(declineResponse.status).toBe(200);

		const response = await cancelRequest(sessionId, requestId, requesterToken);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Only pending or approved requests can be cancelled.",
		});
		expect(await storedRequestStatus(requestId)).toBe("declined");
	});

	it("refuses a request that is already cancelled", async () => {
		const sessionId = await publishSession("Repeat Cancel Test");
		const requestId = await submitRequest(sessionId, requesterToken);
		expect(
			(await cancelRequest(sessionId, requestId, requesterToken)).status,
		).toBe(200);

		const response = await cancelRequest(sessionId, requestId, requesterToken);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "Only pending or approved requests can be cancelled.",
		});
	});
});

describe("Cancel Request racing approve", () => {
	it("leaves one consistent state", async () => {
		const sessionId = await publishSession("Cancel Request Approve Race");
		const requestId = await submitRequest(sessionId, requesterToken);

		const [approvalResponse, cancellationResponse] = await Promise.all([
			approveRequest(sessionId, requestId),
			cancelRequest(sessionId, requestId, requesterToken),
		]);

		// The cancel always succeeds: before the approval it is a Cancel
		// Request, after it a Cancel Booking that Reopens the Session. An
		// approval that loses the race is refused.
		expect(cancellationResponse.status).toBe(200);
		expect([200, 409]).toContain(approvalResponse.status);
		expect(await storedRequestStatus(requestId)).toBe("cancelled");
		expect(await storedSessionStatus(sessionId)).toBe("open");
	});
});
