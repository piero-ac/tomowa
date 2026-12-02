import type { SelectSessionRequest } from "../db/schema.js";
import type { SessionWithOwnerDto } from "./session.js";
import type { PublicProfileDto, PublicProfileSummaryDto } from "./profile.js";

export type SessionRequestStatus = SelectSessionRequest["status"];

export interface SessionRequestDto {
	requestId: string;
	/** Null on a proposal until it is approved. */
	sessionId: string | null;
	/** Set on a proposal within an Availability, null otherwise. */
	availabilityId: string | null;
	proposedStartsAt: string | null;
	proposedDurationMinutes: number | null;
	requesterId: string;
	status: SessionRequestStatus;
	message: string | null;
	createdAt: string;
	respondedAt: string | null;
	updatedAt: string;
}

export interface SessionRequestWithRequesterDto extends SessionRequestDto {
	requester: PublicProfileSummaryDto;
}

export interface UserSessionRequestDto extends SessionRequestDto {
	/** Null on a proposal that has not been approved. */
	session: SessionWithOwnerDto | null;
}

/** Asking to join a published Session, or proposing a time within an Availability. */
export type RequestToReviewKind = "join" | "proposal";

/** A pending, not-yet-started Session Request awaiting the Owner's decision. */
export interface RequestToReviewDto {
	requestId: string;
	kind: RequestToReviewKind;
	/** Set when joining a published Session, null on a proposal. */
	sessionId: string | null;
	/** Set on a proposal, null when joining a published Session. */
	availabilityId: string | null;
	/** The published Session's title, null on a proposal. */
	sessionTitle: string | null;
	startsAt: string;
	durationMinutes: number;
	targetLanguage: string;
	helpLanguage: string;
	message: string | null;
	createdAt: string;
	requester: PublicProfileDto;
}

export interface RequestsToReviewDto {
	items: RequestToReviewDto[];
	total: number;
}
