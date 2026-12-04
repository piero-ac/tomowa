import type {
	SelectAvailability,
	SelectProfile,
	SelectSession,
	SelectSessionRequest,
} from "../db/schema.js";
import type {
	RequestToReviewDto,
	SessionRequestDto,
	SessionRequestWithRequesterDto,
	UserSessionRequestDto,
} from "../types/session-request.js";
import { toSessionWithOwnerDto } from "./session.mapper.js";
import {
	toPublicProfileDto,
	toPublicProfileSummaryDto,
} from "./profile.mapper.js";

interface UserSessionRequestDtoSource {
	request: SelectSessionRequest;
	/** Null on a proposal that has not been approved. */
	session: SelectSession | null;
	owner: SelectProfile | null;
	/** The Partner of `session` (the shared Partner relation). */
	partnerId: string | null;
}

interface SessionRequestWithRequesterDtoSource {
	request: SelectSessionRequest;
	requester: SelectProfile;
}

export function toSessionRequestDto(
	request: SelectSessionRequest,
): SessionRequestDto {
	return {
		requestId: request.id,
		sessionId: request.sessionId,
		availabilityId: request.availabilityId,
		proposedStartsAt: request.proposedStartsAt?.toISOString() ?? null,
		proposedDurationMinutes: request.proposedDurationMinutes,
		requesterId: request.requesterId,
		status: request.status,
		message: request.message,
		createdAt: request.createdAt.toISOString(),
		respondedAt: request.respondedAt?.toISOString() ?? null,
		updatedAt: request.updatedAt.toISOString(),
	};
}

export function toUserSessionRequestDto(
	source: UserSessionRequestDtoSource,
	viewerId: string,
): UserSessionRequestDto {
	return {
		...toSessionRequestDto(source.request),
		session:
			source.session && source.owner
				? toSessionWithOwnerDto(
						{
							session: source.session,
							owner: source.owner,
							partnerId: source.partnerId,
						},
						viewerId,
					)
				: null,
	};
}

export function toSessionRequestWithRequesterDto(
	source: SessionRequestWithRequesterDtoSource,
): SessionRequestWithRequesterDto {
	return {
		...toSessionRequestDto(source.request),
		requester: toPublicProfileSummaryDto(source.requester),
	};
}

export function toJoinRequestToReviewDto(source: {
	request: SelectSessionRequest;
	session: SelectSession;
	requester: SelectProfile;
}): RequestToReviewDto {
	const { request, session, requester } = source;

	return {
		requestId: request.id,
		kind: "join",
		sessionId: session.id,
		availabilityId: null,
		sessionTitle: session.title,
		startsAt: session.startsAt.toISOString(),
		durationMinutes: session.durationMinutes,
		targetLanguage: session.targetLanguage,
		helpLanguage: session.helpLanguage,
		message: request.message,
		createdAt: request.createdAt.toISOString(),
		requester: toPublicProfileDto(requester),
	};
}

export function toProposalToReviewDto(source: {
	request: SelectSessionRequest;
	availability: SelectAvailability;
	requester: SelectProfile;
}): RequestToReviewDto {
	const { request, availability, requester } = source;

	if (!request.proposedStartsAt || request.proposedDurationMinutes === null) {
		throw new Error(`Proposal ${request.id} has no proposed time.`);
	}

	return {
		requestId: request.id,
		kind: "proposal",
		sessionId: null,
		availabilityId: availability.id,
		sessionTitle: null,
		startsAt: request.proposedStartsAt.toISOString(),
		durationMinutes: request.proposedDurationMinutes,
		targetLanguage: availability.targetLanguage,
		helpLanguage: availability.helpLanguage,
		message: request.message,
		createdAt: request.createdAt.toISOString(),
		requester: toPublicProfileDto(requester),
	};
}
