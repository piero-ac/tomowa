import type { ApiSchemas } from "@/api/client";

type SessionWithOwner = ApiSchemas["SessionWithOwner"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/** A published open Session, as `GET /api/sessions` lists it. */
export function openSession(
	overrides: Partial<SessionWithOwner> = {},
): SessionWithOwner {
	return {
		sessionId: crypto.randomUUID(),
		ownerId: "00000000-0000-4000-8000-0000000000aa",
		title: "Casual conversation",
		targetLanguage: "日本語",
		helpLanguage: "Español",
		startsAt: "2026-12-10T11:00:00.000Z",
		durationMinutes: 60,
		status: "open",
		imageKey: null,
		description: "Small talk about the week.",
		createdAt: "2026-11-01T00:00:00.000Z",
		updatedAt: "2026-11-01T00:00:00.000Z",
		owner: {
			userId: "00000000-0000-4000-8000-0000000000aa",
			displayName: "Haruto Mori",
			username: "haruto",
			avatarKey: null,
			nativeLanguage: "日本語",
			learningLanguage: "Español",
		},
		...overrides,
	};
}

/**
 * One of the viewer's Session Requests on a published Session, as
 * `GET /api/me/session-requests` lists it.
 */
export function mySessionRequest(
	session: SessionWithOwner,
	overrides: Partial<UserSessionRequest> = {},
): UserSessionRequest {
	return {
		requestId: crypto.randomUUID(),
		sessionId: session.sessionId,
		availabilityId: null,
		proposedStartsAt: null,
		proposedDurationMinutes: null,
		requesterId: "00000000-0000-4000-8000-000000000002",
		status: "pending",
		message: null,
		createdAt: "2026-11-20T00:00:00.000Z",
		respondedAt: null,
		updatedAt: "2026-11-20T00:00:00.000Z",
		session,
		...overrides,
	};
}
