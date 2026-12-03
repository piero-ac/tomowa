import { inArray } from "drizzle-orm";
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
let requesterToken: string;
let otherToken: string;
let ownerId: string;

const createdSessionIds: string[] = [];
const createdAvailabilityIds: string[] = [];

interface ReviewItem {
	requestId: string;
	kind: string;
	startsAt: string;
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);

	const profile = await request(app)
		.get("/api/me/profile")
		.set("Authorization", `Bearer ${ownerToken}`);
	ownerId = profile.body.userId;
});

afterAll(async () => {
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

async function publish(token: string, title: string, startsAt: Date) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title,
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes: 30,
			meetingLink: "https://example.test/meet/to-review",
			description: "Temporary requests-to-review test.",
		});

	expect(response.status).toBe(201);
	createdSessionIds.push(response.body.sessionId);
	return response.body.sessionId as string;
}

async function requestToJoin(token: string, sessionId: string, message = "") {
	const response = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({ message: message || null });

	expect(response.status).toBe(201);
	return response.body.requestId as string;
}

async function createAvailability(token: string) {
	await deleteOwnAvailability(token);

	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send({
			targetLanguage: "Spanish",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/to-review-availability",
			description: "Requests-to-review test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 0,
			windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
				weekday,
				startTime: "00:00",
				endTime: "24:00",
			})),
		});

	expect(response.status).toBe(201);
	createdAvailabilityIds.push(response.body.availabilityId);
	return response.body.availabilityId as string;
}

async function propose(
	token: string,
	availabilityId: string,
	startsAt: Date,
	durationMinutes = 60,
) {
	const response = await request(app)
		.post(`/api/availabilities/${availabilityId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({
			startsAt: startsAt.toISOString(),
			durationMinutes,
			message: "Proposal to review.",
		});

	expect(response.status).toBe(201);
	return response.body.requestId as string;
}

function toReview(token: string) {
	return request(app)
		.get("/api/me/requests-to-review")
		.set("Authorization", `Bearer ${token}`);
}

function ids(items: ReviewItem[]) {
	return items.map((item) => item.requestId);
}

describe("GET /api/me/requests-to-review", () => {
	it("requires authentication", async () => {
		const response = await request(app).get("/api/me/requests-to-review");

		expect(response.status).toBe(401);
	});

	it("lists the caller's pending requests of both kinds, soonest first, with a total", async () => {
		const laterSessionId = await publish(
			ownerToken,
			"Later Session To Review",
			futureQuarterHour(20, 4),
		);
		const soonerSessionId = await publish(
			ownerToken,
			"Sooner Session To Review",
			futureQuarterHour(20, 1),
		);
		const availabilityId = await createAvailability(ownerToken);

		const laterJoin = await requestToJoin(
			requesterToken,
			laterSessionId,
			"Can I join?",
		);
		const soonerJoin = await requestToJoin(otherToken, soonerSessionId);
		const proposal = await propose(
			otherToken,
			availabilityId,
			futureQuarterHour(20, 2),
		);

		const response = await toReview(ownerToken);

		expect(response.status).toBe(200);
		const items = response.body.items as ReviewItem[];
		expect(response.body.total).toBe(items.length);

		const mine = ids(items).filter((id) =>
			[laterJoin, soonerJoin, proposal].includes(id),
		);
		expect(mine).toEqual([soonerJoin, proposal, laterJoin]);

		const starts = items.map((item) => Date.parse(item.startsAt));
		expect(starts).toEqual([...starts].sort((a, b) => a - b));

		const requesterProfile = await request(app)
			.get("/api/me/profile")
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(items.find((item) => item.requestId === laterJoin)).toEqual({
			requestId: laterJoin,
			kind: "join",
			sessionId: laterSessionId,
			availabilityId: null,
			sessionTitle: "Later Session To Review",
			startsAt: futureQuarterHour(20, 4).toISOString(),
			durationMinutes: 30,
			targetLanguage: "Japanese",
			helpLanguage: "English",
			message: "Can I join?",
			createdAt: expect.any(String),
			requester: {
				userId: requesterProfile.body.userId,
				displayName: requesterProfile.body.displayName,
				username: requesterProfile.body.username,
				avatarKey: requesterProfile.body.avatarKey,
				nativeLanguage: requesterProfile.body.nativeLanguage,
				learningLanguage: requesterProfile.body.learningLanguage,
				bio: requesterProfile.body.bio,
				timezone: requesterProfile.body.timezone,
			},
		});

		expect(items.find((item) => item.requestId === proposal)).toMatchObject({
			requestId: proposal,
			kind: "proposal",
			sessionId: null,
			availabilityId,
			sessionTitle: null,
			startsAt: futureQuarterHour(20, 2).toISOString(),
			durationMinutes: 60,
			targetLanguage: "Spanish",
			helpLanguage: "English",
			message: "Proposal to review.",
		});
	});

	it("leaves out other Owners' requests, non-pending ones, and ones that have started", async () => {
		// Requested by the owner on someone else's Session: not theirs to review.
		const requesterSessionId = await publish(
			requesterToken,
			"Requester's Session",
			futureQuarterHour(21, 1),
		);
		const othersRequest = await requestToJoin(ownerToken, requesterSessionId);

		const sessionId = await publish(
			ownerToken,
			"Decided Session",
			futureQuarterHour(21, 3),
		);
		const declined = await requestToJoin(otherToken, sessionId);
		await request(app)
			.post(`/api/sessions/${sessionId}/requests/${declined}/decline`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.expect(200);
		const cancelled = await requestToJoin(requesterToken, sessionId);
		await request(app)
			.post(`/api/sessions/${sessionId}/requests/${cancelled}/cancel`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.expect(200);

		// Started ones can only be written directly: the API refuses them.
		const startedAt = pastQuarterHour(2);
		const [startedSession] = await db
			.insert(sessions)
			.values({
				ownerId,
				title: "Started Session",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				durationMinutes: 15,
				...sessionTimes(startedAt, 15),
				meetingLink: "https://example.test/meet/started",
				description: "Started.",
			})
			.returning();
		createdSessionIds.push(startedSession.id);
		const availabilityId = await createAvailability(ownerToken);
		const requesterProfile = await request(app)
			.get("/api/me/profile")
			.set("Authorization", `Bearer ${requesterToken}`);
		const started = await db
			.insert(sessionRequests)
			.values([
				{
					sessionId: startedSession.id,
					requesterId: requesterProfile.body.userId,
				},
				{
					availabilityId,
					proposedStartsAt: startedAt,
					proposedDurationMinutes: 30,
					requesterId: requesterProfile.body.userId,
				},
			])
			.returning();

		const response = await toReview(ownerToken);

		expect(response.status).toBe(200);
		const listed = ids(response.body.items);
		for (const excluded of [
			othersRequest,
			declined,
			cancelled,
			...started.map((row) => row.id),
		]) {
			expect(listed).not.toContain(excluded);
		}

		const forRequester = await toReview(requesterToken);
		expect(ids(forRequester.body.items)).toContain(othersRequest);
	});
});
