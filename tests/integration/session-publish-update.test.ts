import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../../src/app.js";
import { db } from "../../src/db/index.js";
import { sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";

let ownerToken: string;
let requesterToken: string;
const createdSessionIds: string[] = [];

function daysFromNow(days: number) {
	return new Date(Date.now() + days * 86_400_000).toISOString();
}

async function publishSession(startsAt: string) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title: "Publish Update Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt,
			durationMinutes: 30,
			meetingLink: "https://example.test/publish-update",
			description: "Temporary publish and update test.",
		});

	if (response.status !== 201 || !response.body.sessionId) {
		throw new Error(`Test session creation failed: ${response.status}`);
	}

	createdSessionIds.push(response.body.sessionId);

	return response.body.sessionId as string;
}

beforeAll(async () => {
	[ownerToken, requesterToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
	]);
});

afterAll(async () => {
	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}
});

describe("publish", () => {
	it("rejects a Session that does not start in the future", async () => {
		const response = await request(app)
			.post("/api/sessions")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				title: "Past Session",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: new Date(Date.now() - 60_000).toISOString(),
				durationMinutes: 30,
				meetingLink: "https://example.test/past",
				description: "This start time has passed.",
			});

		expect(response.status).toBe(400);
		expect(response.body).toEqual({
			message: "Session must start in the future.",
		});
	});

	it("returns the new Session's id and stores it as open", async () => {
		const sessionId = await publishSession(daysFromNow(50));

		const [storedSession] = await db
			.select({ status: sessions.status })
			.from(sessions)
			.where(eq(sessions.id, sessionId));

		expect(storedSession?.status).toBe("open");
	});
});

describe("update", () => {
	it("returns 404 for a Session that does not exist", async () => {
		const response = await request(app)
			.patch("/api/sessions/20000000-0000-4000-8000-000000000099")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ title: "Missing" });

		expect(response.status).toBe(404);
		expect(response.body).toEqual({ message: "Session not found." });
	});

	it("rejects a new start time that is not in the future", async () => {
		const sessionId = await publishSession(daysFromNow(51));

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ startsAt: new Date(Date.now() - 60_000).toISOString() });

		expect(response.status).toBe(400);
		expect(response.body).toEqual({
			message: "Session must start in the future.",
		});
	});

	it("rejects a start time that clashes with another Active Session", async () => {
		const occupiedStartsAt = daysFromNow(52);
		await publishSession(occupiedStartsAt);
		const sessionId = await publishSession(daysFromNow(53));

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ startsAt: occupiedStartsAt });

		expect(response.status).toBe(409);
		expect(response.body).toEqual({
			message: "You already have an active session at this start time.",
		});
	});

	it("lets the Owner change a booked Session's details other than its start time", async () => {
		const sessionId = await publishSession(daysFromNow(54));

		const requestResponse = await request(app)
			.post(`/api/sessions/${sessionId}/requests`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.send({ message: "Booking for update." });

		expect(requestResponse.status).toBe(201);

		const approvalResponse = await request(app)
			.post(
				`/api/sessions/${sessionId}/requests/${requestResponse.body.requestId}/approve`,
			)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(approvalResponse.status).toBe(200);

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ meetingLink: "https://example.test/new-link" });

		expect(response.status).toBe(200);
		expect(response.body.status).toBe("booked");
		expect(response.body.meetingLink).toBe("https://example.test/new-link");
	});
});

describe("meeting link validation", () => {
	const invalidMeetingLinks = [
		["nope", "Meeting link must be a valid URL"],
		["http://", "Meeting link must be a valid URL"],
		["ftp://x.test/a", "Meeting link must use HTTP or HTTPS"],
	] as const;

	it.each(invalidMeetingLinks)(
		"rejects %j when publishing a Session",
		async (meetingLink, expectedError) => {
			const response = await request(app)
				.post("/api/sessions")
				.set("Authorization", `Bearer ${ownerToken}`)
				.send({
					title: "Meeting Link Test",
					targetLanguage: "Japanese",
					helpLanguage: "English",
					startsAt: daysFromNow(60),
					durationMinutes: 30,
					meetingLink,
					description: "Invalid meeting link test.",
				});

			expect(response.status).toBe(400);
			expect(response.body.message).toBe("Validation failed.");
			expect(response.body.errors.fieldErrors.meetingLink).toEqual([
				expectedError,
			]);
		},
	);

	it("accepts an HTTPS meeting link when publishing a Session", async () => {
		const response = await request(app)
			.post("/api/sessions")
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				title: "Meeting Link Test",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: daysFromNow(61),
				durationMinutes: 30,
				meetingLink: "https://meet.example.test/valid",
				description: "Valid meeting link test.",
			});

		expect(response.status).toBe(201);
		createdSessionIds.push(response.body.sessionId);
	});

	it.each(invalidMeetingLinks)(
		"rejects %j when updating a Session",
		async (meetingLink, expectedError) => {
			const sessionId = await publishSession(daysFromNow(62));

			const response = await request(app)
				.patch(`/api/sessions/${sessionId}`)
				.set("Authorization", `Bearer ${ownerToken}`)
				.send({ meetingLink });

			expect(response.status).toBe(400);
			expect(response.body.message).toBe("Validation failed.");
			expect(response.body.errors.fieldErrors.meetingLink).toEqual([
				expectedError,
			]);
		},
	);

	it("accepts an HTTPS meeting link when updating a Session", async () => {
		const sessionId = await publishSession(daysFromNow(63));

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ meetingLink: "https://meet.example.test/updated" });

		expect(response.status).toBe(200);
		expect(response.body.meetingLink).toBe("https://meet.example.test/updated");
	});
});
