import { randomUUID } from "node:crypto";

import { inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { sessions } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { futureQuarterHour } from "../helpers/time.js";

// One rule decides who sees a Meeting Link, on every endpoint that returns a
// Session: its Owner and its current Partner, and nobody else (ADR-0009).
// They get the URL, or `null` before the Owner adds one. Anyone else gets a
// Session with no `meetingLink` field at all.

type Viewer = "owner" | "requester" | "other";
type SessionName = "booked" | "bookedWithoutLink" | "reopened" | "open";
type SessionBody = Record<string, unknown> & { sessionId: string };

const tokens = {} as Record<Viewer, string>;
const sessionIds = {} as Record<SessionName, string>;
const createdSessionIds: string[] = [];

// Unique per run: a Meeting Link can never be reused.
const run = randomUUID();
const bookedLink = `https://example.test/visibility/${run}/booked`;
const formerPartnersLink = `https://example.test/visibility/${run}/former`;
const reopenedLink = `https://example.test/visibility/${run}/reopened`;

function as(viewer: Viewer) {
	return { Authorization: `Bearer ${tokens[viewer]}` };
}

async function expectStatus(
	response: Promise<request.Response>,
	status: number,
) {
	const resolved = await response;

	if (resolved.status !== status) {
		throw new Error(
			`Expected ${status}, got ${resolved.status}: ${JSON.stringify(resolved.body)}`,
		);
	}

	return resolved.body;
}

async function publishSession(daysAhead: number) {
	const body = await expectStatus(
		request(app)
			.post("/api/sessions")
			.set(as("owner"))
			.send({
				title: "Meeting Link Visibility Test",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: futureQuarterHour(daysAhead).toISOString(),
				durationMinutes: 30,
				description: "Temporary meeting link visibility test.",
			}),
		201,
	);

	createdSessionIds.push(body.sessionId);

	return body.sessionId as string;
}

async function requestToJoin(sessionId: string, viewer: Viewer) {
	const body = await expectStatus(
		request(app)
			.post(`/api/sessions/${sessionId}/requests`)
			.set(as(viewer))
			.send({ message: "Meeting link visibility test." }),
		201,
	);

	return body.requestId as string;
}

async function book(sessionId: string, partner: Viewer) {
	const requestId = await requestToJoin(sessionId, partner);

	await expectStatus(
		request(app)
			.post(`/api/sessions/${sessionId}/requests/${requestId}/approve`)
			.set(as("owner")),
		200,
	);

	return requestId;
}

async function setMeetingLink(sessionId: string, meetingLink: string) {
	await expectStatus(
		request(app)
			.patch(`/api/sessions/${sessionId}`)
			.set(as("owner"))
			.send({ meetingLink }),
		200,
	);
}

/** Every item of a paginated list, following `nextCursor`. */
async function allItems(path: string, viewer: Viewer) {
	const items: Record<string, unknown>[] = [];
	let cursor: string | null = null;

	do {
		const body = await expectStatus(
			request(app)
				.get(path)
				.query({ limit: 50, ...(cursor ? { cursor } : {}) })
				.set(as(viewer)),
			200,
		);

		items.push(...body.items);
		cursor = body.nextCursor;
	} while (cursor);

	return items;
}

async function findSession(path: string, viewer: Viewer, sessionId: string) {
	const items = await allItems(path, viewer);

	return items.find((item) => item.sessionId === sessionId) as
		SessionBody | undefined;
}

/** How each endpoint returns one Session to a viewer, if it does. */
const endpoints = {
	"GET /api/sessions": (viewer: Viewer, sessionId: string) =>
		findSession("/api/sessions", viewer, sessionId),
	"GET /api/sessions/{sessionId}": async (viewer: Viewer, sessionId: string) =>
		(await expectStatus(
			request(app).get(`/api/sessions/${sessionId}`).set(as(viewer)),
			200,
		)) as SessionBody,
	"PATCH /api/sessions/{sessionId}": async (
		viewer: Viewer,
		sessionId: string,
	) =>
		(await expectStatus(
			request(app)
				.patch(`/api/sessions/${sessionId}`)
				.set(as(viewer))
				.send({ description: "Still a meeting link visibility test." }),
			200,
		)) as SessionBody,
	"GET /api/me/sessions-created": (viewer: Viewer, sessionId: string) =>
		findSession("/api/me/sessions-created", viewer, sessionId),
	"GET /api/me/sessions-booked": (viewer: Viewer, sessionId: string) =>
		findSession("/api/me/sessions-booked", viewer, sessionId),
	"GET /api/me/session-requests": async (viewer: Viewer, sessionId: string) => {
		const items = await allItems("/api/me/session-requests", viewer);
		const nested = items
			.map((item) => item.session as SessionBody | null)
			.filter((session) => session?.sessionId === sessionId);

		// Every request of the viewer on the Session carries the same view.
		expect(new Set(nested.map((session) => JSON.stringify(session))).size).toBe(
			1,
		);

		return nested[0];
	},
} as const;

type Endpoint = keyof typeof endpoints;

/** The URL, `null` (may see it, none added yet) or no field at all. */
const NO_FIELD: unique symbol = Symbol("no meetingLink field");
type Expected = string | null | typeof NO_FIELD;

const cases: [Endpoint, Viewer, SessionName, Expected][] = [];

function expectEverywhere(
	session: SessionName,
	views: Partial<Record<Viewer, Expected>>,
	endpointNames: Endpoint[],
) {
	for (const endpoint of endpointNames) {
		for (const [viewer, expected] of Object.entries(views)) {
			cases.push([endpoint, viewer as Viewer, session, expected]);
		}
	}
}

// A Booking with a link: `owner` hosts, `requester` is the Partner.
expectEverywhere(
	"booked",
	{ owner: bookedLink, requester: bookedLink, other: NO_FIELD },
	["GET /api/sessions/{sessionId}"],
);
expectEverywhere("booked", { owner: bookedLink }, [
	"PATCH /api/sessions/{sessionId}",
	"GET /api/me/sessions-created",
	"GET /api/me/sessions-booked",
]);
expectEverywhere("booked", { requester: bookedLink }, [
	"GET /api/me/sessions-booked",
	"GET /api/me/session-requests",
]);

// A Booking whose Owner hasn't added a link yet.
expectEverywhere(
	"bookedWithoutLink",
	{ owner: null, requester: null, other: NO_FIELD },
	["GET /api/sessions/{sessionId}"],
);
expectEverywhere("bookedWithoutLink", { owner: null }, [
	"PATCH /api/sessions/{sessionId}",
	"GET /api/me/sessions-created",
	"GET /api/me/sessions-booked",
]);
expectEverywhere("bookedWithoutLink", { requester: null }, [
	"GET /api/me/sessions-booked",
	"GET /api/me/session-requests",
]);

// Reopened after `requester` (now a former Partner) cancelled their Booking,
// then booked by `other`, who got a new link.
expectEverywhere(
	"reopened",
	{ owner: reopenedLink, other: reopenedLink, requester: NO_FIELD },
	["GET /api/sessions/{sessionId}"],
);
expectEverywhere("reopened", { owner: reopenedLink }, [
	"PATCH /api/sessions/{sessionId}",
	"GET /api/me/sessions-created",
	"GET /api/me/sessions-booked",
]);
expectEverywhere("reopened", { other: reopenedLink }, [
	"GET /api/me/sessions-booked",
	"GET /api/me/session-requests",
]);
expectEverywhere("reopened", { requester: NO_FIELD }, [
	"GET /api/me/session-requests",
]);

// An open Session, which `other` has a pending request for.
expectEverywhere(
	"open",
	{ owner: null, other: NO_FIELD, requester: NO_FIELD },
	["GET /api/sessions", "GET /api/sessions/{sessionId}"],
);
expectEverywhere("open", { owner: null }, [
	"PATCH /api/sessions/{sessionId}",
	"GET /api/me/sessions-created",
]);
expectEverywhere("open", { other: NO_FIELD }, ["GET /api/me/session-requests"]);

beforeAll(async () => {
	[tokens.owner, tokens.requester, tokens.other] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);

	sessionIds.booked = await publishSession(140);
	await book(sessionIds.booked, "requester");
	await setMeetingLink(sessionIds.booked, bookedLink);

	sessionIds.bookedWithoutLink = await publishSession(141);
	await book(sessionIds.bookedWithoutLink, "requester");

	sessionIds.reopened = await publishSession(142);
	const formerPartnersRequest = await book(sessionIds.reopened, "requester");
	await setMeetingLink(sessionIds.reopened, formerPartnersLink);
	await expectStatus(
		request(app)
			.post(
				`/api/sessions/${sessionIds.reopened}/requests/${formerPartnersRequest}/cancel`,
			)
			.set(as("requester")),
		200,
	);
	await book(sessionIds.reopened, "other");
	await setMeetingLink(sessionIds.reopened, reopenedLink);

	sessionIds.open = await publishSession(143);
	await requestToJoin(sessionIds.open, "other");
});

afterAll(async () => {
	if (createdSessionIds.length > 0) {
		await db.delete(sessions).where(inArray(sessions.id, createdSessionIds));
	}
});

describe("Meeting Link visibility", () => {
	it.each(cases)(
		"%s as %s on the %s Session",
		async (endpoint, viewer, sessionName, expected) => {
			const session = await endpoints[endpoint](
				viewer,
				sessionIds[sessionName],
			);

			expect(session).toBeDefined();

			if (expected === NO_FIELD) {
				expect(session).not.toHaveProperty("meetingLink");
			} else {
				expect(session).toHaveProperty("meetingLink", expected);
			}
		},
	);

	it("never gives a former Partner the link they had", async () => {
		for (const endpoint of [
			"GET /api/sessions/{sessionId}",
			"GET /api/me/session-requests",
		] as const) {
			const session = await endpoints[endpoint](
				"requester",
				sessionIds.reopened,
			);

			expect(JSON.stringify(session)).not.toContain(formerPartnersLink);
			expect(JSON.stringify(session)).not.toContain(reopenedLink);
		}
	});
});
