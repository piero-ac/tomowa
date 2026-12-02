import type { ApiSchemas } from "@/api/client";

import { profiles } from "./personas";
import { haruto, profileSummary } from "./session-requests";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];
type SessionRequestWithRequester = ApiSchemas["SessionRequestWithRequester"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/** A Booking on the owner Persona's published Session, with Haruto as Partner. */
export function hostedBooking(
	overrides: Partial<BookedSession> = {},
): BookedSession {
	return {
		sessionId: "20000000-0000-4000-8000-000000000011",
		ownerId: profiles.owner.userId,
		owner: profileSummary(profiles.owner),
		title: "Daily routines",
		targetLanguage: "日本語",
		helpLanguage: "Español",
		startsAt: "2030-01-12T21:30:00.000Z",
		durationMinutes: 30,
		status: "booked",
		meetingLink: "https://meet.example.com/daily-routines",
		imageKey: null,
		description: "Talk about your day.",
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
		...overrides,
	};
}

/** A Booking on the owner Persona's published Session, with the requester Persona as Partner. */
export function joinedBooking(
	overrides: Partial<BookedSession> = {},
): BookedSession {
	return hostedBooking({
		sessionId: "20000000-0000-4000-8000-000000000012",
		title: "Ordering food",
		startsAt: "2030-01-11T14:30:00.000Z",
		durationMinutes: 45,
		meetingLink: "https://meet.example.com/ordering-food",
		...overrides,
	});
}

/** A Booking made from the owner Persona's Availability, with the requester Persona as Partner. */
export function availabilityBooking(
	overrides: Partial<BookedSession> = {},
): BookedSession {
	return hostedBooking({
		sessionId: "20000000-0000-4000-8000-000000000013",
		title: "日本語 practice",
		startsAt: "2030-01-10T12:00:00.000Z",
		durationMinutes: 30,
		meetingLink: "https://meet.example.com/akari",
		description: "",
		...overrides,
	});
}

/** The owner Persona's open published Session. */
export function myOpenSession(
	overrides: Partial<OwnedSession> = {},
): OwnedSession {
	return {
		...hostedBooking({
			sessionId: "20000000-0000-4000-8000-000000000014",
			title: "Travel stories",
			startsAt: "2030-01-13T10:00:00.000Z",
			durationMinutes: 60,
			status: "open",
			meetingLink: "https://meet.example.com/travel",
		}),
		meetingLink: "https://meet.example.com/travel",
		requestSummary: {
			pending: 2,
			approved: 0,
			declined: 0,
			cancelled: 0,
			total: 2,
		},
		...overrides,
	};
}

/** The approved Session Request behind a Booking, as its Owner sees it. */
export function approvedRequestOn(
	booking: BookedSession,
	overrides: Partial<SessionRequestWithRequester> = {},
): SessionRequestWithRequester {
	return {
		requestId: `31${booking.sessionId.slice(2)}`,
		sessionId: booking.sessionId,
		availabilityId: null,
		proposedStartsAt: null,
		proposedDurationMinutes: null,
		requesterId: haruto.userId,
		status: "approved",
		message: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		respondedAt: "2026-01-02T00:00:00.000Z",
		updatedAt: "2026-01-02T00:00:00.000Z",
		requester: haruto,
		...overrides,
	};
}

/** The requester Persona's approved Session Request behind a Booking. */
export function myApprovedRequestFor(
	booking: BookedSession,
	overrides: Partial<UserSessionRequest> = {},
): UserSessionRequest {
	return {
		requestId: `32${booking.sessionId.slice(2)}`,
		sessionId: booking.sessionId,
		availabilityId: null,
		proposedStartsAt: null,
		proposedDurationMinutes: null,
		requesterId: profiles.requester.userId,
		status: "approved",
		message: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		respondedAt: "2026-01-02T00:00:00.000Z",
		updatedAt: "2026-01-02T00:00:00.000Z",
		session: booking,
		...overrides,
	};
}
