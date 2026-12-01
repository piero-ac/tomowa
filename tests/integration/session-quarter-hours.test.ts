import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessions, type InsertSession } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour, sessionTimes } from "../helpers/time.js";

const START_MESSAGE =
	"Start time must be on a quarter hour (:00, :15, :30 or :45) with no seconds";
const DURATION_MESSAGE = "Duration must be a multiple of 15 minutes";

let ownerToken: string;
const createdSessionIds: string[] = [];

function offGrid(date: Date, minutes: number, seconds = 0, ms = 0) {
	const shifted = new Date(date);
	shifted.setUTCMinutes(minutes, seconds, ms);
	return shifted.toISOString();
}

async function publish(overrides: Record<string, unknown>) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title: "Quarter Hour Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: futureQuarterHour(70).toISOString(),
			durationMinutes: 30,
			meetingLink: "https://example.test/quarter-hour",
			description: "Temporary quarter hour test.",
			...overrides,
		});

	if (response.status === 201) {
		createdSessionIds.push(response.body.sessionId);
	}

	return response;
}

beforeAll(async () => {
	ownerToken = await getAccessToken("owner@example.test");
});

afterAll(async () => {
	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}
});

describe("publishing on quarter hours", () => {
	it("refuses a start at 10:07", async () => {
		const response = await publish({
			startsAt: offGrid(futureQuarterHour(70, 10), 7),
		});

		expect(response.status).toBe(400);
		expect(response.body.errors.fieldErrors.startsAt).toEqual([START_MESSAGE]);
	});

	it.each([
		["seconds", 30, 0],
		["milliseconds", 0, 500],
	])("refuses a start with %s", async (_label, seconds, ms) => {
		const response = await publish({
			startsAt: offGrid(futureQuarterHour(70, 10), 15, seconds, ms),
		});

		expect(response.status).toBe(400);
		expect(response.body.errors.fieldErrors.startsAt).toEqual([START_MESSAGE]);
	});

	it("refuses a duration of 20 minutes", async () => {
		const response = await publish({ durationMinutes: 20 });

		expect(response.status).toBe(400);
		expect(response.body.errors.fieldErrors.durationMinutes).toEqual([
			DURATION_MESSAGE,
		]);
	});
});

describe("database quarter-hour constraint", () => {
	let sessionId: string;

	beforeAll(async () => {
		const response = await publish({
			startsAt: futureQuarterHour(84).toISOString(),
		});
		sessionId = response.body.sessionId;
	});

	it.each<[string, Partial<InsertSession>]>([
		[
			"an off-grid start",
			sessionTimes(new Date(offGrid(futureQuarterHour(84), 7))),
		],
		[
			"a start with seconds",
			sessionTimes(new Date(offGrid(futureQuarterHour(84), 0, 1))),
		],
		[
			"an off-grid duration",
			{ durationMinutes: 20, ...sessionTimes(futureQuarterHour(84), 20) },
		],
	])("rejects %s on an Active Session", async (_label, changes) => {
		const write = db
			.update(sessions)
			.set(changes)
			.where(eq(sessions.id, sessionId));

		await expect(write).rejects.toMatchObject({
			cause: { constraint_name: "sessions_quarter_hour_check" },
		});
	});
});

describe("accepted durations", () => {
	it.each([15, 30, 45, 60, 75, 90, 105, 120])(
		"accepts a duration of %i minutes",
		async (durationMinutes) => {
			const response = await publish({
				startsAt: futureQuarterHour(71 + durationMinutes / 15).toISOString(),
				durationMinutes,
			});

			expect(response.status).toBe(201);
		},
	);
});

describe("updating on quarter hours", () => {
	async function publishOpen(daysAhead: number) {
		const response = await publish({
			startsAt: futureQuarterHour(daysAhead).toISOString(),
		});

		expect(response.status).toBe(201);
		return response.body.sessionId as string;
	}

	function update(sessionId: string, changes: Record<string, unknown>) {
		return request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send(changes);
	}

	it("refuses an off-grid start", async () => {
		const sessionId = await publishOpen(81);

		const response = await update(sessionId, {
			startsAt: offGrid(futureQuarterHour(81), 50),
		});

		expect(response.status).toBe(400);
		expect(response.body.errors.fieldErrors.startsAt).toEqual([START_MESSAGE]);
	});

	it("refuses an off-grid duration", async () => {
		const sessionId = await publishOpen(82);

		const response = await update(sessionId, { durationMinutes: 50 });

		expect(response.status).toBe(400);
		expect(response.body.errors.fieldErrors.durationMinutes).toEqual([
			DURATION_MESSAGE,
		]);
	});

	it("refuses a duration change once the Session is booked", async () => {
		const sessionId = await publishOpen(83);
		const requesterToken = await getAccessToken("requester@example.test");

		const requestResponse = await request(app)
			.post(`/api/sessions/${sessionId}/requests`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.send({ message: "Booking for duration change." });
		expect(requestResponse.status).toBe(201);

		const approvalResponse = await request(app)
			.post(
				`/api/sessions/${sessionId}/requests/${requestResponse.body.requestId}/approve`,
			)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(approvalResponse.status).toBe(200);

		const response = await update(sessionId, { durationMinutes: 60 });

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "A booked session's duration cannot be changed.",
		});
	});
});
