import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import {
	availabilities,
	sessionRequests,
	sessions,
} from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { deleteOwnAvailability } from "../helpers/availability.js";
import {
	futureQuarterHour,
	pastQuarterHour,
	sessionTimes,
} from "../helpers/time.js";

let ownerToken: string;
let approvedRequesterToken: string;
let unrelatedToken: string;

const createdSessionIds: string[] = [];
const createdAvailabilityIds: string[] = [];

beforeAll(async () => {
	[ownerToken, approvedRequesterToken, unrelatedToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterAll(async () => {
	// A Session made from a proposal is linked from its approved request, so
	// delete proposals first, then the Sessions, then the Availabilities.
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(sessionRequests)
			.where(inArray(sessionRequests.availabilityId, createdAvailabilityIds));
	}

	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}

	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(availabilities)
			.where(inArray(availabilities.id, createdAvailabilityIds));
	}
});

async function createTestSession(title: string, startsInDays: number) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title,
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: futureQuarterHour(startsInDays).toISOString(),
			durationMinutes: 30,
			description: "Temporary booked-session test.",
		});

	if (response.status !== 201 || !response.body.sessionId) {
		throw new Error(`Test session creation failed: ${response.status}`);
	}

	createdSessionIds.push(response.body.sessionId);

	return response.body.sessionId as string;
}

async function bookSession(sessionId: string, meetingLink?: string) {
	const requestResponse = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${approvedRequesterToken}`)
		.send({
			message: "Please book this session.",
		});

	expect(requestResponse.status).toBe(201);

	await request(app)
		.post(
			`/api/sessions/${sessionId}/requests/${requestResponse.body.requestId}/approve`,
		)
		.set("Authorization", `Bearer ${ownerToken}`)
		.expect(200);

	if (meetingLink) {
		await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ meetingLink })
			.expect(200);
	}

	return requestResponse.body.requestId as string;
}

/** The Owner's Availability, a proposal from the requester, and its approval. */
async function bookFromAvailability(startsAt: Date) {
	await deleteOwnAvailability(ownerToken);

	const availabilityResponse = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/booked-from-availability",
			description: "Booked sessions test.",
			allowedDurations: [30],
			minimumNoticeHours: 0,
			windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
				weekday,
				startTime: "00:00",
				endTime: "24:00",
			})),
		});

	expect(availabilityResponse.status).toBe(201);
	const availabilityId = availabilityResponse.body.availabilityId as string;
	createdAvailabilityIds.push(availabilityId);

	const proposalResponse = await request(app)
		.post(`/api/availabilities/${availabilityId}/requests`)
		.set("Authorization", `Bearer ${approvedRequesterToken}`)
		.send({ startsAt: startsAt.toISOString(), durationMinutes: 30 });

	expect(proposalResponse.status).toBe(201);
	const requestId = proposalResponse.body.requestId as string;

	const approveResponse = await request(app)
		.post(`/api/availabilities/${availabilityId}/requests/${requestId}/approve`)
		.set("Authorization", `Bearer ${ownerToken}`)
		.send();

	expect(approveResponse.status).toBe(200);
	createdSessionIds.push(approveResponse.body.sessionId);

	return {
		sessionId: approveResponse.body.sessionId as string,
		requestId,
	};
}

describe("GET /api/me/sessions-booked", () => {
	it("returns an empty list when the user has no booked sessions", async () => {
		const response = await request(app)
			.get("/api/me/sessions-booked")
			.set("Authorization", `Bearer ${unrelatedToken}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			items: [],
			nextCursor: null,
		});
	});

	it("returns future booked sessions to owners and approved requesters", async () => {
		const nearestSessionId = await createTestSession(
			"Nearest Booked Session",
			80,
		);

		const laterSessionId = await createTestSession("Later Booked Session", 81);

		const openSessionId = await createTestSession("Open Session", 79);

		const pastSessionId = await createTestSession("Past Booked Session", 82);

		await bookSession(nearestSessionId, "https://example.test/nearest-booked");
		await bookSession(laterSessionId, "https://example.test/later-booked");
		await bookSession(pastSessionId);

		await db
			.update(sessions)
			.set(sessionTimes(pastQuarterHour()))
			.where(eq(sessions.id, pastSessionId));

		const ownerResponse = await request(app)
			.get("/api/me/sessions-booked")
			.set("Authorization", `Bearer ${ownerToken}`);

		const requesterResponse = await request(app)
			.get("/api/me/sessions-booked")
			.set("Authorization", `Bearer ${approvedRequesterToken}`);

		const unrelatedResponse = await request(app)
			.get("/api/me/sessions-booked")
			.set("Authorization", `Bearer ${unrelatedToken}`);

		expect(ownerResponse.status).toBe(200);
		expect(requesterResponse.status).toBe(200);
		expect(unrelatedResponse.status).toBe(200);

		for (const response of [ownerResponse, requesterResponse]) {
			expect(response.body.items).toHaveLength(2);
			expect(response.body.nextCursor).toBeNull();

			expect(
				response.body.items.map(
					(session: { sessionId: string }) => session.sessionId,
				),
			).toEqual([nearestSessionId, laterSessionId]);

			expect(response.body.items[0]).toMatchObject({
				sessionId: nearestSessionId,
				status: "booked",
				meetingLink: "https://example.test/nearest-booked",
			});

			expect(response.body.items[1]).toMatchObject({
				sessionId: laterSessionId,
				status: "booked",
				meetingLink: "https://example.test/later-booked",
			});

			for (const session of response.body.items) {
				expect(session.owner).toEqual({
					userId: session.ownerId,
					displayName: "Session Owner",
					username: null,
					avatarKey: null,
					nativeLanguage: null,
					learningLanguage: null,
				});

				expect(session.owner).not.toHaveProperty("bio");
				expect(session.owner).not.toHaveProperty("timezone");
				expect(session.owner).not.toHaveProperty("createdAt");
			}
		}

		expect(unrelatedResponse.body).toEqual({
			items: [],
			nextCursor: null,
		});

		expect(
			ownerResponse.body.items.some(
				(session: { sessionId: string }) =>
					session.sessionId === openSessionId ||
					session.sessionId === pastSessionId,
			),
		).toBe(false);

		for (const token of [ownerToken, approvedRequesterToken]) {
			const firstPage = await request(app)
				.get("/api/me/sessions-booked")
				.query({ limit: 1 })
				.set("Authorization", `Bearer ${token}`);

			expect(firstPage.status).toBe(200);
			expect(firstPage.body.items).toHaveLength(1);
			expect(firstPage.body.items[0].sessionId).toBe(nearestSessionId);
			expect(firstPage.body.nextCursor).toEqual(expect.any(String));

			const secondPage = await request(app)
				.get("/api/me/sessions-booked")
				.query({
					limit: 1,
					cursor: firstPage.body.nextCursor,
				})
				.set("Authorization", `Bearer ${token}`);

			expect(secondPage.status).toBe(200);
			expect(secondPage.body.items).toHaveLength(1);
			expect(secondPage.body.items[0].sessionId).toBe(laterSessionId);
			expect(secondPage.body.nextCursor).toBeNull();
		}
	});

	it("says who each Booking is with, which request booked it and where it came from", async () => {
		// Proposals must fall within the 4-week Openings horizon. Day 18 at
		// 03:00 UTC is used by no other test.
		const fromAvailability = await bookFromAvailability(
			futureQuarterHour(18, 3),
		);
		const publishedSessionId = await createTestSession(
			"Published Booked Session",
			83,
		);
		const publishedRequestId = await bookSession(
			publishedSessionId,
			"https://example.test/published-booked",
		);

		const requester = {
			userId: expect.any(String),
			displayName: "Session Requester",
			username: null,
			avatarKey: null,
			nativeLanguage: null,
			learningLanguage: null,
		};

		for (const token of [ownerToken, approvedRequesterToken]) {
			const response = await request(app)
				.get("/api/me/sessions-booked")
				.set("Authorization", `Bearer ${token}`);

			expect(response.status).toBe(200);

			const booking = (sessionId: string) =>
				response.body.items.find(
					(item: { sessionId: string }) => item.sessionId === sessionId,
				);

			expect(booking(fromAvailability.sessionId)).toMatchObject({
				status: "booked",
				owner: { displayName: "Session Owner" },
				partner: requester,
				approvedRequestId: fromAvailability.requestId,
				fromAvailability: true,
			});
			expect(booking(publishedSessionId)).toMatchObject({
				status: "booked",
				title: "Published Booked Session",
				meetingLink: "https://example.test/published-booked",
				owner: { displayName: "Session Owner" },
				partner: requester,
				approvedRequestId: publishedRequestId,
				fromAvailability: false,
			});

			for (const item of response.body.items) {
				expect(Object.keys(item.partner).sort()).toEqual(
					Object.keys(item.owner).sort(),
				);
				expect(item.partner.userId).not.toBe(item.ownerId);
				expect(item).not.toHaveProperty("availabilityId");
			}
		}
	});
});
