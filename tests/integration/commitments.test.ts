import { inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessions } from "../../src/db/schema.js";
import { MINUTE_MS } from "../../src/lib/time.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour } from "../helpers/time.js";

const OWN_OVERLAP_MESSAGE =
	"You already have an active session during this time.";
const REQUESTER_OVERLAP_MESSAGE =
	"The requester already has a session during this time.";

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
const createdSessionIds: string[] = [];

function plusMinutes(date: Date, minutes: number) {
	return new Date(date.getTime() + minutes * MINUTE_MS);
}

async function publish(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await request(app)
		.post("/api/sessions")
		.set("Authorization", `Bearer ${token}`)
		.send({
			title: "Commitments Test",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: startsAt.toISOString(),
			durationMinutes,
			meetingLink: "https://example.test/commitments",
			description: "Temporary Commitments test.",
		});

	if (response.status === 201) {
		createdSessionIds.push(response.body.sessionId);
	}

	return response;
}

async function publishOk(token: string, startsAt: Date, durationMinutes = 30) {
	const response = await publish(token, startsAt, durationMinutes);

	expect(response.status).toBe(201);
	return response.body.sessionId as string;
}

function requestSession(token: string, sessionId: string) {
	return request(app)
		.post(`/api/sessions/${sessionId}/requests`)
		.set("Authorization", `Bearer ${token}`)
		.send({});
}

async function requestOk(token: string, sessionId: string) {
	const response = await requestSession(token, sessionId);

	expect(response.status).toBe(201);
	return response.body.requestId as string;
}

function approve(token: string, sessionId: string, requestId: string) {
	return request(app)
		.post(`/api/sessions/${sessionId}/requests/${requestId}/approve`)
		.set("Authorization", `Bearer ${token}`);
}

/** The `partnerToken` user becomes the Partner in a Booking of a new `hostToken` Session. */
async function bookAsPartner(
	hostToken: string,
	partnerToken: string,
	startsAt: Date,
	durationMinutes = 30,
) {
	const sessionId = await publishOk(hostToken, startsAt, durationMinutes);
	const requestId = await requestOk(partnerToken, sessionId);
	const approval = await approve(hostToken, sessionId, requestId);

	expect(approval.status).toBe(200);
	return sessionId;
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

describe("an Owner's Bookings as Partner", () => {
	it("refuses publishing a Session over a Booking where the Owner is the Partner", async () => {
		const tenOClock = futureQuarterHour(110, 10);
		await bookAsPartner(otherToken, ownerToken, tenOClock);

		const response = await publish(ownerToken, plusMinutes(tenOClock, 15));

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OWN_OVERLAP_MESSAGE });
	});

	it("allows publishing right after a Booking where the Owner is the Partner", async () => {
		const tenOClock = futureQuarterHour(111, 10);
		await bookAsPartner(otherToken, ownerToken, tenOClock);

		const response = await publish(ownerToken, plusMinutes(tenOClock, 30));

		expect(response.status).toBe(201);
	});

	it("refuses moving a Session onto a Booking where the Owner is the Partner", async () => {
		const tenOClock = futureQuarterHour(112, 10);
		await bookAsPartner(otherToken, ownerToken, tenOClock);
		const sessionId = await publishOk(ownerToken, futureQuarterHour(112, 14));

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ startsAt: tenOClock.toISOString() });

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OWN_OVERLAP_MESSAGE });
	});

	it("refuses lengthening a Session into a Booking where the Owner is the Partner", async () => {
		const tenOClock = futureQuarterHour(113, 10);
		const sessionId = await publishOk(ownerToken, tenOClock);
		await bookAsPartner(otherToken, ownerToken, plusMinutes(tenOClock, 30));

		const response = await request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ durationMinutes: 45 });

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OWN_OVERLAP_MESSAGE });
	});
});

describe("requesting a Session", () => {
	it("refuses a Session that overlaps one of the Requester's own Active Sessions", async () => {
		const tenOClock = futureQuarterHour(114, 10);
		await publishOk(requesterToken, tenOClock);
		const sessionId = await publishOk(ownerToken, plusMinutes(tenOClock, 15));

		const response = await requestSession(requesterToken, sessionId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OWN_OVERLAP_MESSAGE });
	});

	it("refuses a Session that overlaps a Booking where the Requester is the Partner", async () => {
		const tenOClock = futureQuarterHour(115, 10);
		await bookAsPartner(otherToken, requesterToken, tenOClock);
		const sessionId = await publishOk(ownerToken, plusMinutes(tenOClock, 15));

		const response = await requestSession(requesterToken, sessionId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: OWN_OVERLAP_MESSAGE });
	});

	it("allows several pending requests that overlap each other", async () => {
		const tenOClock = futureQuarterHour(116, 10);
		const ownerSessionId = await publishOk(ownerToken, tenOClock);
		const otherSessionId = await publishOk(
			otherToken,
			plusMinutes(tenOClock, 15),
		);

		const first = await requestSession(requesterToken, ownerSessionId);
		const second = await requestSession(requesterToken, otherSessionId);

		expect(first.status).toBe(201);
		expect(second.status).toBe(201);
	});
});

describe("approving a Session Request", () => {
	it("refuses when the Requester has since published an overlapping Session", async () => {
		const tenOClock = futureQuarterHour(117, 10);
		const sessionId = await publishOk(ownerToken, tenOClock);
		const requestId = await requestOk(requesterToken, sessionId);
		await publishOk(requesterToken, plusMinutes(tenOClock, 15));

		const response = await approve(ownerToken, sessionId, requestId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: REQUESTER_OVERLAP_MESSAGE });
	});

	it("refuses when the Requester has since become the Partner in an overlapping Booking", async () => {
		const tenOClock = futureQuarterHour(118, 10);
		const ownerSessionId = await publishOk(ownerToken, tenOClock);
		const ownerRequestId = await requestOk(requesterToken, ownerSessionId);
		await bookAsPartner(otherToken, requesterToken, plusMinutes(tenOClock, 15));

		const response = await approve(ownerToken, ownerSessionId, ownerRequestId);

		expect(response.status).toBe(409);
		expect(response.body).toEqual({ message: REQUESTER_OVERLAP_MESSAGE });

		const requests = await request(app)
			.get(`/api/sessions/${ownerSessionId}/requests`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(requests.body.items).toEqual([
			expect.objectContaining({ requestId: ownerRequestId, status: "pending" }),
		]);
	});

	it("lets exactly one of two Owners approving the same Requester for overlapping times succeed", async () => {
		const tenOClock = futureQuarterHour(119, 10);
		const ownerSessionId = await publishOk(ownerToken, tenOClock);
		const otherSessionId = await publishOk(
			otherToken,
			plusMinutes(tenOClock, 15),
		);
		const ownerRequestId = await requestOk(requesterToken, ownerSessionId);
		const otherRequestId = await requestOk(requesterToken, otherSessionId);

		const responses = await Promise.all([
			approve(ownerToken, ownerSessionId, ownerRequestId),
			approve(otherToken, otherSessionId, otherRequestId),
		]);

		expect(responses.map((response) => response.status).sort()).toEqual([
			200, 409,
		]);
		expect(responses.find((response) => response.status === 409)?.body).toEqual(
			{ message: REQUESTER_OVERLAP_MESSAGE },
		);

		const statuses = await db
			.select({ status: sessions.status })
			.from(sessions)
			.where(inArray(sessions.id, [ownerSessionId, otherSessionId]));

		expect(statuses.map((row) => row.status).sort()).toEqual([
			"booked",
			"open",
		]);
	});
});
