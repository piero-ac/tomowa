import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import {
	futureQuarterHour,
	pastQuarterHour,
	sessionTimes,
} from "../helpers/time.js";

// The Owner adds, changes or removes a Booking's Meeting Link (ADR-0009).

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
const createdSessionIds: string[] = [];

async function publishSession(startsAt: Date) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${ownerToken}`)
		.send({
			title: "Meeting Link Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes: 30,
			meetingLink: `https://example.test/meeting-link/${startsAt.getTime()}`,
			description: "Temporary meeting link test.",
		});

	if (response.status !== 201 || !response.body.sessionId) {
		throw new Error(`Test session creation failed: ${response.status}`);
	}

	createdSessionIds.push(response.body.sessionId);

	return response.body.sessionId as string;
}

async function bookSession(startsAt: Date) {
	const sessionId = await publishSession(startsAt);

	const requestResponse = await request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${requesterToken}`)
		.send({ message: "Book me for the meeting link test." });

	if (requestResponse.status !== 201) {
		throw new Error(`Test request failed: ${requestResponse.status}`);
	}

	const approvalResponse = await request(app)
		.post(
			`/api/sessions/${sessionId}/requests/${requestResponse.body.requestId}/approve`,
		)
		.set("Authorization", `Bearer ${ownerToken}`);

	if (approvalResponse.status !== 200) {
		throw new Error(`Test approval failed: ${approvalResponse.status}`);
	}

	return sessionId;
}

function setMeetingLink(
	sessionId: string,
	meetingLink: string | null,
	token = ownerToken,
) {
	return request(app)
		.patch(`/api/sessions/${sessionId}`)
		.set("Authorization", `Bearer ${token}`)
		.send({ meetingLink });
}

async function bookedSessionAs(token: string, sessionId: string) {
	const response = await request(app)
		.get("/api/me/sessions-booked")
		.query({ limit: 50 })
		.set("Authorization", `Bearer ${token}`);

	expect(response.status).toBe(200);

	return response.body.items.find(
		(item: { sessionId: string }) => item.sessionId === sessionId,
	);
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
});

describe("on a booked Session that hasn't started", () => {
	it("lets the Owner set, change and clear the Meeting Link, which the Owner and the Partner then see", async () => {
		const sessionId = await bookSession(futureQuarterHour(120));

		const setResponse = await setMeetingLink(
			sessionId,
			"https://example.test/meeting-link/first",
		);

		expect(setResponse.status).toBe(200);
		expect(setResponse.body.meetingLink).toBe(
			"https://example.test/meeting-link/first",
		);

		const changeResponse = await setMeetingLink(
			sessionId,
			"https://example.test/meeting-link/second",
		);

		expect(changeResponse.status).toBe(200);
		expect(changeResponse.body.meetingLink).toBe(
			"https://example.test/meeting-link/second",
		);
		expect((await bookedSessionAs(requesterToken, sessionId)).meetingLink).toBe(
			"https://example.test/meeting-link/second",
		);

		const clearResponse = await setMeetingLink(sessionId, null);

		expect(clearResponse.status).toBe(200);
		expect(clearResponse.body.meetingLink).toBeNull();
		expect(
			(await bookedSessionAs(ownerToken, sessionId)).meetingLink,
		).toBeNull();
		expect(
			(await bookedSessionAs(requesterToken, sessionId)).meetingLink,
		).toBeNull();

		const ownerView = await request(app)
			.get(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`);
		const partnerView = await request(app)
			.get(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(ownerView.body.meetingLink).toBeNull();
		expect(partnerView.body.meetingLink).toBeNull();
	});

	it("lets nobody but the Owner change the Meeting Link", async () => {
		const sessionId = await bookSession(futureQuarterHour(121));

		for (const token of [requesterToken, otherToken]) {
			const response = await setMeetingLink(
				sessionId,
				"https://example.test/meeting-link/not-the-owner",
				token,
			);

			expect(response.status).toBe(403);
			expect(response.body).toEqual({
				message: "Only the session owner can update it.",
			});
		}
	});
});

describe("on a Session that isn't booked or has started", () => {
	it.each([["https://example.test/meeting-link/on-open"], [null]] as const)(
		"rejects setting %j on an open Session",
		async (meetingLink) => {
			const sessionId = await publishSession(
				futureQuarterHour(122, meetingLink === null ? 10 : 12),
			);

			const response = await setMeetingLink(sessionId, meetingLink);

			expect(response.status).toBe(409);
			expect(response.body).toEqual({
				message: "Session is no longer booked.",
			});
		},
	);

	it.each(["cancelled", "completed"] as const)(
		"rejects setting the link on a %s Session",
		async (status) => {
			const sessionId = await bookSession(
				futureQuarterHour(123, status === "cancelled" ? 10 : 12),
			);
			await db
				.update(sessions)
				.set({ status })
				.where(eq(sessions.id, sessionId));

			const response = await setMeetingLink(
				sessionId,
				"https://example.test/meeting-link/inactive",
			);

			expect(response.status).toBe(409);
			expect(response.body).toEqual({
				message: "Cancelled or completed sessions cannot be updated.",
			});
		},
	);

	it("rejects setting or clearing the link on a booked Session that has started", async () => {
		const sessionId = await bookSession(futureQuarterHour(124));
		await db
			.update(sessions)
			.set(sessionTimes(pastQuarterHour()))
			.where(eq(sessions.id, sessionId));

		for (const meetingLink of [
			"https://example.test/meeting-link/started",
			null,
		]) {
			const response = await setMeetingLink(sessionId, meetingLink);

			expect(response.status).toBe(409);
			expect(response.body).toEqual({
				message: "Session has already started.",
			});
		}
	});
});
