import { inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { availabilities, sessions } from "../../src/db/schema.js";
import { MINUTE_MS } from "../../src/lib/time.js";
import { getAccessToken } from "../helpers/auth.js";
import { deleteOwnAvailability } from "../helpers/availability.js";
import { futureQuarterHour } from "../helpers/time.js";

// Openings only reach 4 weeks ahead, so these tests can't use the far-off
// days other files use. They use days 20 to 27 at 03:00 to 04:00 UTC.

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

function plusMinutes(date: Date, minutes: number) {
	return new Date(date.getTime() + minutes * MINUTE_MS);
}

async function createAvailability(token: string) {
	await deleteOwnAvailability(token);

	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send({
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/openings",
			description: "Openings test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 0,
			windows: allWeek,
		});

	expect(response.status).toBe(201);
	createdAvailabilityIds.push(response.body.availabilityId);
	return response.body.availabilityId as string;
}

async function publishOk(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Openings Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/openings",
			description: "Temporary Openings test.",
		});

	expect(response.status).toBe(201);
	createdSessionIds.push(response.body.sessionId);
	return response.body.sessionId as string;
}

function getOpenings(token: string, availabilityId: string) {
	return request(app)
		.get(`/api/availabilities/${availabilityId}/openings`)
		.set("Authorization", `Bearer ${token}`);
}

function startsFor(
	body: { durationMinutes: number; startsAt: string[] }[],
	durationMinutes: number,
) {
	return body.find((item) => item.durationMinutes === durationMinutes)!
		.startsAt;
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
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

describe("GET /api/availabilities/:availabilityId/openings", () => {
	it("returns the UTC start instants for each allowed duration", async () => {
		const availabilityId = await createAvailability(ownerToken);

		const response = await getOpenings(requesterToken, availabilityId);

		expect(response.status).toBe(200);
		expect(
			response.body.map(
				(item: { durationMinutes: number }) => item.durationMinutes,
			),
		).toEqual([30, 60]);

		const thirtyMinuteStarts = startsFor(response.body, 30);
		const sample = futureQuarterHour(20, 3, 15).toISOString();

		expect(thirtyMinuteStarts).toContain(sample);
		for (const start of thirtyMinuteStarts) {
			expect(start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/);
		}
	});

	it("leaves out times that overlap the Owner's Active Sessions and Bookings as Partner", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const ownSession = futureQuarterHour(20, 3);
		const partnerSession = futureQuarterHour(21, 3);

		await publishOk(ownerToken, ownSession);

		const otherSessionId = await publishOk(otherToken, partnerSession);
		const requested = await request(app)
			.post(`/api/sessions/${otherSessionId}/requests`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({});
		expect(requested.status).toBe(201);
		const approved = await request(app)
			.post(
				`/api/sessions/${otherSessionId}/requests/${requested.body.requestId}/approve`,
			)
			.set("Authorization", `Bearer ${otherToken}`);
		expect(approved.status).toBe(200);

		const response = await getOpenings(requesterToken, availabilityId);
		const starts = startsFor(response.body, 30);

		expect(starts).not.toContain(ownSession.toISOString());
		expect(starts).not.toContain(plusMinutes(ownSession, 15).toISOString());
		expect(starts).toContain(plusMinutes(ownSession, -30).toISOString());
		expect(starts).toContain(plusMinutes(ownSession, 30).toISOString());
		expect(starts).not.toContain(partnerSession.toISOString());
		expect(starts).toContain(plusMinutes(partnerSession, 30).toISOString());
	});

	it("returns 404 for a deleted Availability", async () => {
		const availabilityId = await createAvailability(ownerToken);
		const deleted = await request(app)
			.delete(`/api/availabilities/${availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(deleted.status).toBe(204);

		const response = await getOpenings(requesterToken, availabilityId);

		expect(response.status).toBe(404);
		expect(response.body).toEqual({ message: "Availability not found." });
	});
});
