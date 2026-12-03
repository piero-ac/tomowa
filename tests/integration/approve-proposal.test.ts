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

// Proposals must fall within the 4-week Openings horizon. This file uses
// days 24 and 25 between 00:00 and 06:00 UTC.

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
			meetingLink: "https://example.test/meet/approve-proposal",
			description: "Approve proposal test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 0,
			windows: allWeek,
			...overrides,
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

function approveProposal(
	token: string,
	availabilityId: string,
	requestId: string,
) {
	return request(app)
		.post(`/api/availabilities/${availabilityId}/requests/${requestId}/approve`)
		.set("Authorization", `Bearer ${token}`)
		.send();
}

async function approveOk(availabilityId: string, requestId: string) {
	const response = await approveProposal(ownerToken, availabilityId, requestId);

	expect(response.status).toBe(200);
	createdSessionIds.push(response.body.sessionId);
	return response.body.sessionId as string;
}

async function publishOk(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Approve Proposal Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/approve-proposal",
			description: "Temporary approve proposal test.",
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

function getSession(token: string, sessionId: string) {
	return request(app)
		.get(`/api/sessions/${sessionId}`)
		.set("Authorization", `Bearer ${token}`);
}

async function openingsFor(token: string, availabilityId: string) {
	const response = await request(app)
		.get(`/api/availabilities/${availabilityId}/openings`)
		.set("Authorization", `Bearer ${token}`);

	expect(response.status).toBe(200);
	const thirty = (
		response.body as { durationMinutes: number; startsAt: string[] }[]
	).find((entry) => entry.durationMinutes === 30);

	return thirty?.startsAt ?? [];
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
});

afterEach(async () => {
	// Sessions created by approval are linked from their approved request, so
	// delete proposals first, then the Sessions.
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

describe("POST /api/availabilities/:availabilityId/requests/:requestId/approve", () => {
	it("creates a booked Session from the Availability with the Requester as Partner", async () => {
		const availabilityId = await createAvailability(ownerToken, {
			targetLanguage: "Spanish",
			helpLanguage: "Korean",
		});
		const startsAt = futureQuarterHour(24, 1);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			startsAt,
			60,
		);

		const response = await approveProposal(
			ownerToken,
			availabilityId,
			requestId,
		);

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			requestId,
			status: "approved",
			sessionId: expect.any(String),
		});
		const sessionId = response.body.sessionId as string;
		createdSessionIds.push(sessionId);

		const ownerView = await getSession(ownerToken, sessionId);

		expect(ownerView.status).toBe(200);
		expect(ownerView.body).toMatchObject({
			sessionId,
			title: "Spanish practice",
			targetLanguage: "Spanish",
			helpLanguage: "Korean",
			description: "Approve proposal test.",
			startsAt: startsAt.toISOString(),
			durationMinutes: 60,
			status: "booked",
			meetingLink: "https://example.test/meet/approve-proposal",
		});

		// The link back to the Availability isn't in the API response; it is
		// what makes the Session unlisted and cancelled by Cancel Booking.
		const [stored] = await db
			.select({ availabilityId: sessions.availabilityId })
			.from(sessions)
			.where(eq(sessions.id, sessionId));
		expect(stored?.availabilityId).toBe(availabilityId);

		const booked = await request(app)
			.get("/api/me/sessions-booked")
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(booked.status).toBe(200);
		expect(
			booked.body.items.map((item: { sessionId: string }) => item.sessionId),
		).toContain(sessionId);
	});

	it("Declines the Owner's other pending proposals that overlap, and leaves the rest pending", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const approvedId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 1),
			60,
		);
		const overlappingId = await proposeOk(
			otherToken,
			availabilityId,
			futureQuarterHour(24, 1, 30),
		);
		const touchingId = await proposeOk(
			otherToken,
			availabilityId,
			futureQuarterHour(24, 2),
		);
		const laterId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 4),
		);

		await approveOk(availabilityId, approvedId);

		expect(await requestStatus(overlappingId)).toBe("declined");
		expect(await requestStatus(touchingId)).toBe("pending");
		expect(await requestStatus(laterId)).toBe("pending");
	});

	it("refuses with 409 once the proposed time has started", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 5),
		);

		await db
			.update(sessionRequests)
			.set({ proposedStartsAt: pastQuarterHour() })
			.where(eq(sessionRequests.id, requestId));

		const response = await approveProposal(
			ownerToken,
			availabilityId,
			requestId,
		);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "The proposed time has already started.",
		});
		expect(await requestStatus(requestId)).toBe("pending");
	});

	it("refuses with 409 when the Requester has since gained an overlapping Commitment", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(25, 1);
		const requestId = await proposeOk(requesterToken, availabilityId, startsAt);

		await publishOk(requesterToken, startsAt);

		const response = await approveProposal(
			ownerToken,
			availabilityId,
			requestId,
		);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "The requester already has a session during this time.",
		});
		expect(await requestStatus(requestId)).toBe("pending");
	});

	it("refuses with 409 when the Owner has since become a Partner at an overlapping time", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(25, 3);
		const requestId = await proposeOk(requesterToken, availabilityId, startsAt);

		const otherSessionId = await publishOk(otherToken, startsAt);
		const ownerRequest = await request(app)
			.post(`/api/sessions/${otherSessionId}/requests`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({});
		expect(ownerRequest.status).toBe(201);
		const ownerApproval = await request(app)
			.post(
				`/api/sessions/${otherSessionId}/requests/${ownerRequest.body.requestId}/approve`,
			)
			.set("Authorization", `Bearer ${otherToken}`)
			.send();
		expect(ownerApproval.status).toBe(200);

		const response = await approveProposal(
			ownerToken,
			availabilityId,
			requestId,
		);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "You already have an active session during this time.",
		});
		expect(await requestStatus(requestId)).toBe("pending");
	});

	it("lets only the Owner approve", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 5),
		);

		const response = await approveProposal(
			requesterToken,
			availabilityId,
			requestId,
		);

		expect(response.status).toBe(403);
		expect(await requestStatus(requestId)).toBe("pending");
	});

	it("lets exactly one of two parallel approvals of overlapping proposals succeed", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const [requesterProposal, otherProposal] = await Promise.all([
			proposeOk(requesterToken, availabilityId, futureQuarterHour(25, 5), 60),
			proposeOk(otherToken, availabilityId, futureQuarterHour(25, 5, 30)),
		]);

		const responses = await Promise.all([
			approveProposal(ownerToken, availabilityId, requesterProposal),
			approveProposal(ownerToken, availabilityId, otherProposal),
		]);

		for (const response of responses) {
			if (response.status === 200) {
				createdSessionIds.push(response.body.sessionId);
			}
		}

		expect(responses.map((response) => response.status).sort()).toEqual([
			200, 409,
		]);
		expect(
			[
				await requestStatus(requesterProposal),
				await requestStatus(otherProposal),
			].sort(),
		).toEqual(["approved", "declined"]);
	});
});

describe("Sessions created from an Availability", () => {
	it("are unlisted: absent from GET /api/sessions and refused for direct requests", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 3),
		);
		const sessionId = await approveOk(availabilityId, requestId);

		// Cancel Booking would otherwise leave it open; force it open to prove
		// that being unlisted doesn't depend on the status.
		await db
			.update(sessions)
			.set({ status: "open" })
			.where(eq(sessions.id, sessionId));

		const listed: string[] = [];
		let cursor: string | null = null;
		do {
			const page: request.Response = await request(app)
				.get("/api/sessions")
				.query({ limit: 50, ...(cursor ? { cursor } : {}) })
				.set("Authorization", `Bearer ${otherToken}`);
			expect(page.status).toBe(200);
			listed.push(
				...page.body.items.map((item: { sessionId: string }) => item.sessionId),
			);
			cursor = page.body.nextCursor;
		} while (cursor);

		expect(listed).not.toContain(sessionId);

		const direct = await request(app)
			.post(`/api/sessions/${sessionId}/requests`)
			.set("Authorization", `Bearer ${otherToken}`)
			.send({});

		expect(direct.status).toBe(409);
		expect(direct.body).toEqual({
			message: "Sessions created from an Availability cannot be requested.",
		});
	});

	it("show the Meeting Link only to the Owner and the Partner", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 3),
		);
		const sessionId = await approveOk(availabilityId, requestId);

		const [ownerView, partnerView, otherView] = await Promise.all([
			getSession(ownerToken, sessionId),
			getSession(requesterToken, sessionId),
			getSession(otherToken, sessionId),
		]);

		expect(ownerView.body.meetingLink).toBe(
			"https://example.test/meet/approve-proposal",
		);
		expect(partnerView.body.meetingLink).toBe(
			"https://example.test/meet/approve-proposal",
		);
		expect(otherView.status).toBe(200);
		expect(otherView.body).not.toHaveProperty("meetingLink");
	});

	it("are cancelled, not Reopened, by Cancel Booking, so the time is an Opening again", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const startsAt = futureQuarterHour(24, 4, 30);
		const requestId = await proposeOk(requesterToken, availabilityId, startsAt);
		const sessionId = await approveOk(availabilityId, requestId);

		expect(await openingsFor(otherToken, availabilityId)).not.toContain(
			startsAt.toISOString(),
		);

		const cancelled = await request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/cancel`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.send();

		expect(cancelled.status).toBe(200);
		expect(cancelled.body).toMatchObject({ requestId, status: "cancelled" });

		const session = await getSession(ownerToken, sessionId);
		expect(session.body.status).toBe("cancelled");
		expect(await openingsFor(otherToken, availabilityId)).toContain(
			startsAt.toISOString(),
		);
	});

	it("can be cancelled by the Owner with Cancel Session", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const requestId = await proposeOk(
			requesterToken,
			availabilityId,
			futureQuarterHour(24, 5, 30),
		);
		const sessionId = await approveOk(availabilityId, requestId);

		const response = await request(app)
			.delete(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send();

		expect(response.status).toBeLessThan(300);
		const session = await getSession(ownerToken, sessionId);
		expect(session.body.status).toBe("cancelled");
		expect(await requestStatus(requestId)).toBe("cancelled");
	});
});

describe("PATCH /api/availabilities/:availabilityId after proposals", () => {
	it("leaves existing Bookings and pending proposals untouched", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const bookedAt = futureQuarterHour(26, 1);
		const pendingAt = futureQuarterHour(26, 3);
		const approvedId = await proposeOk(
			requesterToken,
			availabilityId,
			bookedAt,
			60,
		);
		const pendingId = await proposeOk(otherToken, availabilityId, pendingAt);
		const sessionId = await approveOk(availabilityId, approvedId);

		const changed = await request(app)
			.patch(`/api/availabilities/${availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				targetLanguage: "Korean",
				meetingLink: "https://example.test/meet/changed",
				allowedDurations: [45],
				windows: [{ weekday: 1, startTime: "09:00", endTime: "09:45" }],
			});
		expect(changed.status).toBe(200);

		const booked = await getSession(ownerToken, sessionId);
		expect(booked.body).toMatchObject({
			status: "booked",
			targetLanguage: "Japanese",
			startsAt: bookedAt.toISOString(),
			durationMinutes: 60,
			meetingLink: "https://example.test/meet/approve-proposal",
		});

		const proposals = await request(app)
			.get(`/api/availabilities/${availabilityId}/requests`)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(proposals.status).toBe(200);
		expect(proposals.body.items).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					requestId: pendingId,
					status: "pending",
					proposedStartsAt: pendingAt.toISOString(),
					proposedDurationMinutes: 30,
				}),
			]),
		);

		// Outside the new hours, but it was proposed under the old ones.
		const approvedLater = await approveProposal(
			ownerToken,
			availabilityId,
			pendingId,
		);
		expect(approvedLater.status).toBe(200);
		createdSessionIds.push(approvedLater.body.sessionId);
	});
});
