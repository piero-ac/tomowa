import type {
	SelectProfile,
	SelectSession,
	SelectSessionRequest,
} from "../db/schema.js";
import type {
	SessionRequestDto,
	SessionRequestWithRequesterDto,
	UserSessionRequestDto,
} from "../types/session-request.js";
import { toSessionWithOwnerDto } from "./session.mapper.js";
import { toPublicProfileSummaryDto } from "./profile.mapper.js";

interface UserSessionRequestDtoSource {
	request: SelectSessionRequest;
	/** Null on a proposal that has not been approved. */
	session: SelectSession | null;
	owner: SelectProfile | null;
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
): UserSessionRequestDto {
	return {
		...toSessionRequestDto(source.request),
		session:
			source.session && source.owner
				? toSessionWithOwnerDto(
						{
							session: source.session,
							owner: source.owner,
						},
						{ includeMeetingLink: source.request.status === "approved" },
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
