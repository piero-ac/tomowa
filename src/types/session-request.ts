import type { SelectSessionRequest } from "../db/schema.js";
import type { SessionWithOwnerDto } from "./session.js";
import type { PublicProfileSummaryDto } from "./profile.js";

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
