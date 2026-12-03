import { inArray } from "drizzle-orm";
import request from "supertest";
import { Temporal } from "temporal-polyfill";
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

// The seeded Owner's time zone; the Availability's window is written in it.
const ownerTimezone = "America/New_York";

let ownerToken: string;
let requesterToken: string;
const createdSessionIds: string[] = [];
const createdAvailabilityIds: string[] = [];

/** 00:00 local, `daysAhead` days from today in the Owner's zone. */
function localMidnight(daysAhead: number) {
	return Temporal.Now.zonedDateTimeISO(ownerTimezone)
		.startOfDay()
		.add({ days: daysAhead });
}

beforeAll(async () => {
	[ownerToken, requesterToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
	]);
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

describe("browsing and proposing agree on Openings", () => {
	it("accepts a proposal at every Opening the browse endpoint shows", async () => {
		// One short weekly window, a few days out so no Opening is near `now`.
		const firstDay = localMidnight(3);

		await deleteOwnAvailability(ownerToken);
		const created = await request(app)
			.post("/api/availabilities")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				targetLanguage: "Japanese",
				helpLanguage: "English",
				meetingLink: "https://example.test/meet/browse-and-propose",
				description: "Browse and propose test.",
				allowedDurations: [30, 60],
				minimumNoticeHours: 0,
				windows: [
					{ weekday: firstDay.dayOfWeek, startTime: "00:00", endTime: "01:30" },
				],
			});
		expect(created.status).toBe(201);
		const availabilityId = created.body.availabilityId as string;
		createdAvailabilityIds.push(availabilityId);

		// An Owner Commitment inside the first window instance removes some
		// Openings; the ones left must still be proposable.
		const published = await request(app)
			.post("/api/sessions")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				title: "Browse And Propose Test",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: new Date(
					firstDay.add({ minutes: 30 }).epochMilliseconds,
				).toISOString(),
				durationMinutes: 30,
				meetingLink: "https://example.test/browse-and-propose",
				description: "Temporary browse and propose test.",
			});
		expect(published.status).toBe(201);
		createdSessionIds.push(published.body.sessionId);

		const browsed = await request(app)
			.get(`/api/availabilities/${availabilityId}/openings`)
			.set("Authorization", `Bearer ${requesterToken}`);
		expect(browsed.status).toBe(200);

		const offered = (
			browsed.body as { durationMinutes: number; startsAt: string[] }[]
		).flatMap((item) =>
			item.startsAt.map((startsAt) => ({
				startsAt,
				durationMinutes: item.durationMinutes,
			})),
		);

		// The Commitment really did take some Openings away.
		expect(offered.length).toBeGreaterThan(0);
		expect(offered).not.toContainEqual({
			startsAt: new Date(
				firstDay.add({ minutes: 30 }).epochMilliseconds,
			).toISOString(),
			durationMinutes: 30,
		});

		const refused: unknown[] = [];

		for (const opening of offered) {
			const proposed = await request(app)
				.post(`/api/availabilities/${availabilityId}/requests`)
				.set("Authorization", `Bearer ${requesterToken}`)
				.send(opening);

			if (proposed.status !== 201) {
				refused.push({ opening, status: proposed.status, body: proposed.body });
				continue;
			}

			// Cancel so the 3-pending limit doesn't refuse the next one.
			const cancelled = await request(app)
				.post(
					`/api/availabilities/${availabilityId}/requests/${proposed.body.requestId}/cancel`,
				)
				.set("Authorization", `Bearer ${requesterToken}`)
				.send({});
			expect(cancelled.status).toBe(200);
		}

		expect(refused).toEqual([]);
	});
});
