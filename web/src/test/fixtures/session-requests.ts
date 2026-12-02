import type { ApiSchemas } from "@/api/client";

import { profiles } from "./personas";

type RequestToReview = ApiSchemas["RequestToReview"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];
type PublicProfileSummary = ApiSchemas["PublicProfileSummary"];
type PublicProfile = ApiSchemas["PublicProfile"];
type Profile = ApiSchemas["Profile"];

/** What others see of a Persona's Profile. */
export function publicProfile(profile: Profile): PublicProfile {
	return {
		userId: profile.userId,
		displayName: profile.displayName,
		username: profile.username,
		bio: profile.bio,
		avatarKey: profile.avatarKey,
		nativeLanguage: profile.nativeLanguage,
		learningLanguage: profile.learningLanguage,
		timezone: profile.timezone,
	};
}

/** The short form of a Persona's Profile, as on a Session's Owner. */
export function profileSummary(profile: Profile): PublicProfileSummary {
	return {
		userId: profile.userId,
		displayName: profile.displayName,
		username: profile.username,
		avatarKey: profile.avatarKey,
		nativeLanguage: profile.nativeLanguage,
		learningLanguage: profile.learningLanguage,
	};
}

/** A Requester who is not one of the Personas. */
export const haruto: PublicProfile = {
	userId: "00000000-0000-4000-8000-000000000010",
	displayName: "Haruto Mori",
	username: "haruto",
	bio: null,
	avatarKey: null,
	nativeLanguage: "Español",
	learningLanguage: "日本語",
	timezone: "Europe/Madrid",
};

/** A proposal within the owner Persona's Availability, from the requester. */
export function proposalToReview(
	overrides: Partial<RequestToReview> = {},
): RequestToReview {
	return {
		requestId: "30000000-0000-4000-8000-000000000001",
		kind: "proposal",
		sessionId: null,
		availabilityId: "50000000-0000-4000-8000-000000000001",
		sessionTitle: null,
		startsAt: "2030-01-10T22:00:00.000Z",
		durationMinutes: 30,
		targetLanguage: "日本語",
		helpLanguage: "Español",
		message: "Could we practise one evening?",
		createdAt: "2026-01-01T00:00:00.000Z",
		requester: publicProfile(profiles.requester),
		...overrides,
	};
}

/** A request to join the owner Persona's published Session. */
export function joinRequestToReview(
	overrides: Partial<RequestToReview> = {},
): RequestToReview {
	return {
		requestId: "30000000-0000-4000-8000-000000000002",
		kind: "join",
		sessionId: "20000000-0000-4000-8000-000000000001",
		availabilityId: null,
		sessionTitle: "Ordering food",
		startsAt: "2030-01-11T00:15:00.000Z",
		durationMinutes: 45,
		targetLanguage: "日本語",
		helpLanguage: "Español",
		message: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		requester: haruto,
		...overrides,
	};
}

/** The requester Persona's pending request to join the owner's Session. */
export function sentJoinRequest(
	overrides: Partial<UserSessionRequest> = {},
): UserSessionRequest {
	return {
		requestId: "30000000-0000-4000-8000-000000000003",
		sessionId: "20000000-0000-4000-8000-000000000002",
		availabilityId: null,
		proposedStartsAt: null,
		proposedDurationMinutes: null,
		requesterId: profiles.requester.userId,
		status: "pending",
		message: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		respondedAt: null,
		updatedAt: "2026-01-01T00:00:00.000Z",
		session: {
			sessionId: "20000000-0000-4000-8000-000000000002",
			ownerId: profiles.owner.userId,
			owner: profileSummary(profiles.owner),
			title: "Daily routines",
			targetLanguage: "日本語",
			helpLanguage: "Español",
			startsAt: "2030-01-12T01:00:00.000Z",
			durationMinutes: 30,
			status: "open",
			imageKey: null,
			description: "Talk about your day.",
			createdAt: "2026-01-01T00:00:00.000Z",
			updatedAt: "2026-01-01T00:00:00.000Z",
		},
		...overrides,
	};
}

/** The requester Persona's pending proposal within the owner's Availability. */
export function sentProposal(
	overrides: Partial<UserSessionRequest> = {},
): UserSessionRequest {
	return {
		requestId: "30000000-0000-4000-8000-000000000004",
		sessionId: null,
		availabilityId: "50000000-0000-4000-8000-000000000001",
		proposedStartsAt: "2030-01-10T22:00:00.000Z",
		proposedDurationMinutes: 30,
		requesterId: profiles.requester.userId,
		status: "pending",
		message: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		respondedAt: null,
		updatedAt: "2026-01-01T00:00:00.000Z",
		session: null,
		...overrides,
	};
}
