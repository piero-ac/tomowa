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
import { futureQuarterHour, pastQuarterHour } from "../helpers/time.js";

// Proposals must fall within the 4-week Openings horizon. Times that should
// be accepted use days 22 and 23 between 00:00 and 06:00 UTC.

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

async function createAvailability(
	token: string,
	overrides: Record<string, unknown> = {},
) {
	await deleteOwnAvailability(token);

	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send({
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/proposals",
			description: "Proposals test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 0,
			windows: allWeek,
			...overrides,
		});

	expect(response.status).toBe(201);
	createdAvailabilityIds.push(response.body.availabilityId);
	return response.body.availabilityId as string;
}

function propose(
	token: string,
	availabilityId: string,
	body: Record<string, unknown>,
) {
	return request(app)
		.post(`/api/availabilities/${availabilityId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send(body);
}

async function publishOk(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Proposals Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/proposals",
			description: "Temporary proposals test.",
		});

	expect(response.status).toBe(201);
	createdSessionIds.push(response.body.sessionId);
	return response.body.sessionId as string;
}

function plusMinutes(date: Date, minutes: number) {
	return new Date(date.getTime() + minutes * 60_000);
}

/** The next quarter hour at least `minutes` from now. */
function quarterHourAfter(minutes: number) {
	const quarter = 15 * 60_000;
	const earliest = Date.now() + minutes * 60_000;

	return new Date(Math.ceil(earliest / quarter) * quarter);
}

const notAnOpening = {
	message: "That time is not an Opening.",
	code: "not_an_opening",
};

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterEach(async () => {
	// Keep the 3-pending limit from leaking between tests.
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(sessionRequests)
			.where(inArray(sessionRequests.availabilityId, createdAvailabilityIds));
	}
});

afterAll(async () => {
	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}

	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(availabilities)
			.where(inArray(availabilities.id, createdAvailabilityIds));
	}
});

describe("POST /api/availabilities/:availabilityId/requests", () => {
	it("creates a pending proposal at an Opening", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(22, 3);

		const response = await propose(requesterToken, availabilityId, {
			startsAt: startsAt.toISOString(),
			durationMinutes: 30,
			message: "Could we practise then?",
		});

		expect(response.status).toBe(201);
		expect(response.body).toMatchObject({
			sessionId: null,
			availabilityId,
			proposedStartsAt: startsAt.toISOString(),
			proposedDurationMinutes: 30,
			status: "pending",
			message: "Could we practise then?",
			respondedAt: null,
		});
		expect(response.body.requestId).toEqual(expect.any(String));
	});

	it("refuses an off-grid start or duration with 400", async () => {
		const availabilityId = await createAvailability(ownerToken);

		const offStart = await propose(requesterToken, availabilityId, {
			startsAt: plusMinutes(futureQuarterHour(22, 3), 5).toISOString(),
			durationMinutes: 30,
		});
		const offDuration = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(22, 3).toISOString(),
			durationMinutes: 40,
		});

		expect(offStart.status).toBe(400);
		expect(offStart.body.errors.fieldErrors.startsAt).toEqual([
			"Start time must be on a quarter hour (:00, :15, :30 or :45) with no seconds",
		]);
		expect(offDuration.status).toBe(400);
		expect(offDuration.body.errors.fieldErrors.durationMinutes).toEqual([
			"Duration must be a multiple of 15 minutes",
		]);
	});

	it("refuses a duration the Availability doesn't allow with 409", async () => {
		const availabilityId = await createAvailability(ownerToken);

		const response = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(22, 3).toISOString(),
			durationMinutes: 45,
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual(notAnOpening);
	});

	it("refuses a time outside every window with 409", async () => {
		// The seeded owner's zone is America/New_York: 03:00 UTC is evening
		// there, outside a 06:00-12:00 local window.
		const availabilityId = await createAvailability(ownerToken, {
			windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
				weekday,
				startTime: "06:00",
				endTime: "12:00",
			})),
		});

		const response = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(22, 3).toISOString(),
			durationMinutes: 30,
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual(notAnOpening);
	});

	it("refuses a time sooner than the Owner's notice with 409", async () => {
		const availabilityId = await createAvailability(ownerToken, {
			minimumNoticeHours: 12,
		});

		const response = await propose(requesterToken, availabilityId, {
			startsAt: quarterHourAfter(60).toISOString(),
			durationMinutes: 30,
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual(notAnOpening);
	});

	it("refuses a time beyond the 4-week horizon with 409", async () => {
		const availabilityId = await createAvailability(ownerToken);

		const response = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(30, 3).toISOString(),
			durationMinutes: 30,
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual(notAnOpening);
	});

	it("refuses a time that overlaps the Owner's Commitments with 409", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const ownSession = futureQuarterHour(22, 1);
		await publishOk(ownerToken, ownSession);

		const overlapping = await propose(requesterToken, availabilityId, {
			startsAt: plusMinutes(ownSession, 15).toISOString(),
			durationMinutes: 30,
		});
		const touching = await propose(requesterToken, availabilityId, {
			startsAt: plusMinutes(ownSession, 30).toISOString(),
			durationMinutes: 30,
		});

		expect(overlapping.status).toBe(409);
		expect(overlapping.body).toEqual(notAnOpening);
		expect(touching.status).toBe(201);
	});

	it("refuses a proposal on your own Availability with 403", async () => {
		const availabilityId = await createAvailability(ownerToken);

		const response = await propose(ownerToken, availabilityId, {
			startsAt: futureQuarterHour(22, 3).toISOString(),
			durationMinutes: 30,
		});

		expect(response.status).toBe(403);
	});

	it("refuses a time that overlaps the Requester's own Commitments with 409", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requesterSession = futureQuarterHour(23, 2);
		await publishOk(requesterToken, requesterSession);

		const response = await propose(requesterToken, availabilityId, {
			startsAt: plusMinutes(requesterSession, 15).toISOString(),
			durationMinutes: 30,
		});

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "You already have an active session during this time.",
		});
	});

	it("refuses a deleted Availability with 409 and an unknown one with 404", async () => {
		const availabilityId = await createAvailability(ownerToken);
		await request(app)
			.delete(`/api/availabilities/${availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.expect(204);

		const deleted = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(22, 3).toISOString(),
			durationMinutes: 30,
		});
		const unknown = await propose(
			requesterToken,
			"00000000-0000-4000-8000-000000000000",
			{ startsAt: futureQuarterHour(22, 3).toISOString(), durationMinutes: 30 },
		);

		expect(deleted.status).toBe(409);
		expect(unknown.status).toBe(404);
	});

	it("allows 3 pending proposals with one Owner, overlapping each other, and refuses a 4th, counting ones on an Availability since replaced", async () => {
		const first = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(22, 4);

		for (const offset of [0, 15]) {
			const response = await propose(requesterToken, first, {
				startsAt: plusMinutes(startsAt, offset).toISOString(),
				durationMinutes: 30,
			});
			expect(response.status).toBe(201);
		}

		const second = await createAvailability(ownerToken);
		const third = await propose(requesterToken, second, {
			startsAt: startsAt.toISOString(),
			durationMinutes: 30,
		});
		expect(third.status).toBe(201);

		const fourth = await propose(requesterToken, second, {
			startsAt: futureQuarterHour(23, 4).toISOString(),
			durationMinutes: 60,
		});

		expect(fourth.status).toBe(409);
		expect(fourth.body).toEqual({
			message: "You already have 3 pending requests with this owner.",
		});

		const otherOwner = await createAvailability(otherToken);
		const elsewhere = await propose(requesterToken, otherOwner, {
			startsAt: futureQuarterHour(23, 4).toISOString(),
			durationMinutes: 30,
		});

		expect(elsewhere.status).toBe(201);
	});
});

describe("GET /api/availabilities/:availabilityId/requests", () => {
	it("lists the Availability's proposals, newest first, to its Owner only", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const first = await propose(requesterToken, availabilityId, {
			startsAt: futureQuarterHour(22, 5).toISOString(),
			durationMinutes: 30,
		});
		const second = await propose(otherToken, availabilityId, {
			startsAt: futureQuarterHour(22, 5).toISOString(),
			durationMinutes: 60,
			message: "Hello!",
		});
		expect(first.status).toBe(201);
		expect(second.status).toBe(201);

		const response = await request(app)
			.get(`/api/availabilities/${availabilityId}/requests`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(response.status).toBe(200);
		expect(response.body.nextCursor).toBeNull();
		expect(
			response.body.items.map((item: { requestId: string }) => item.requestId),
		).toEqual([second.body.requestId, first.body.requestId]);
		expect(response.body.items[0]).toMatchObject({
			availabilityId,
			sessionId: null,
			proposedStartsAt: futureQuarterHour(22, 5).toISOString(),
			proposedDurationMinutes: 60,
			status: "pending",
			message: "Hello!",
			requester: { userId: expect.any(String) },
		});

		const forbidden = await request(app)
			.get(`/api/availabilities/${availabilityId}/requests`)
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(forbidden.status).toBe(403);
	});
});

async function proposeOk(availabilityId: string, startsAt: Date) {
	const response = await propose(requesterToken, availabilityId, {
		startsAt: startsAt.toISOString(),
		durationMinutes: 30,
	});

	expect(response.status).toBe(201);
	return response.body.requestId as string;
}

/** Moves a proposal's time into the past, as if it had started. */
async function startProposal(requestId: string) {
	await db
		.update(sessionRequests)
		.set({ proposedStartsAt: pastQuarterHour() })
		.where(eq(sessionRequests.id, requestId));
}

function act(
	token: string,
	availabilityId: string,
	requestId: string,
	action: "decline" | "cancel",
) {
	return request(app)
		.post(
			`/api/availabilities/${availabilityId}/requests/${requestId}/${action}`,
		)
		.set("Authorization", `Bearer ${token}`);
}

describe("POST /api/availabilities/:availabilityId/requests/:requestId/decline", () => {
	it("lets the Owner Decline a pending proposal", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(availabilityId, futureQuarterHour(23, 0));

		const forbidden = await act(
			requesterToken,
			availabilityId,
			requestId,
			"decline",
		);
		const response = await act(
			ownerToken,
			availabilityId,
			requestId,
			"decline",
		);
		const again = await act(ownerToken, availabilityId, requestId, "decline");

		expect(forbidden.status).toBe(403);
		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			requestId,
			availabilityId,
			status: "declined",
			respondedAt: expect.any(String),
		});
		expect(again.status).toBe(409);
	});

	it("refuses once the proposed time has started", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(availabilityId, futureQuarterHour(23, 0));
		await startProposal(requestId);

		const response = await act(
			ownerToken,
			availabilityId,
			requestId,
			"decline",
		);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "The proposed time has already started.",
		});
	});

	it("returns 404 for a request that isn't on this Availability", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(availabilityId, futureQuarterHour(23, 0));
		const otherAvailabilityId = await createAvailability(ownerToken);

		const response = await act(
			ownerToken,
			otherAvailabilityId,
			requestId,
			"decline",
		);

		expect(response.status).toBe(404);
	});
});

describe("POST /api/availabilities/:availabilityId/requests/:requestId/cancel", () => {
	it("lets the Requester Cancel Request on a pending proposal", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(availabilityId, futureQuarterHour(23, 1));

		const forbidden = await act(
			ownerToken,
			availabilityId,
			requestId,
			"cancel",
		);
		const response = await act(
			requesterToken,
			availabilityId,
			requestId,
			"cancel",
		);
		const again = await act(
			requesterToken,
			availabilityId,
			requestId,
			"cancel",
		);

		expect(forbidden.status).toBe(403);
		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({ requestId, status: "cancelled" });
		expect(again.status).toBe(409);
	});

	it("refuses once the proposed time has started", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(availabilityId, futureQuarterHour(23, 1));
		await startProposal(requestId);

		const response = await act(
			requesterToken,
			availabilityId,
			requestId,
			"cancel",
		);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "The proposed time has already started.",
		});
	});
});

describe("GET /api/me/session-requests", () => {
	it("includes the Requester's proposals with their Availability and proposed time", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(23, 5);
		const requestId = await proposeOk(availabilityId, startsAt);

		const response = await request(app)
			.get("/api/me/session-requests")
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(response.status).toBe(200);
		const item = response.body.items.find(
			(candidate: { requestId: string }) => candidate.requestId === requestId,
		);
		expect(item).toMatchObject({
			requestId,
			sessionId: null,
			session: null,
			availabilityId,
			proposedStartsAt: startsAt.toISOString(),
			proposedDurationMinutes: 30,
			status: "pending",
		});
	});
});
