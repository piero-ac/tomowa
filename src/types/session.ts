import type { InsertSession, SelectSession } from "../db/schema.js";
import type { PublicProfileSummaryDto } from "./profile.js";

export interface CreateSessionResponseDto {
	sessionId: string;
}

export type SessionStatus = SelectSession["status"];

export interface SessionDto {
	sessionId: string;
	ownerId: string;
	title: string;
	targetLanguage: string;
	helpLanguage: string;
	startsAt: string;
	durationMinutes: number;
	status: SessionStatus;
	imageKey: string | null;
	description: string;
	createdAt: string;
	updatedAt: string;
	/**
	 * Only for the Session's Owner and current Partner (ADR-0009): the URL, or
	 * `null` before the Owner adds one. Anyone else gets no field at all.
	 */
	meetingLink?: string | null;
}

export interface SessionWithOwnerDto extends SessionDto {
	owner: PublicProfileSummaryDto;
}

export type CreateSessionInput = Pick<
	InsertSession,
	| "ownerId"
	| "title"
	| "targetLanguage"
	| "helpLanguage"
	| "startsAt"
	| "durationMinutes"
	| "imageKey"
	| "description"
>;

export type UpdateSessionInput = Partial<
	Pick<
		InsertSession,
		| "title"
		| "targetLanguage"
		| "helpLanguage"
		| "startsAt"
		| "durationMinutes"
		| "meetingLink"
		| "imageKey"
		| "description"
	>
>;

export interface SessionRequestSummaryDto {
	pending: number;
	approved: number;
	declined: number;
	cancelled: number;
	total: number;
}

export interface OwnedSessionDto extends SessionWithOwnerDto {
	requestSummary: SessionRequestSummaryDto;
}

/**
 * A Booking as the Owner or the Partner sees it. `fromAvailability` is the
 * only origin exposed; the Session's `availabilityId` stays hidden.
 */
export interface BookedSessionDto extends SessionWithOwnerDto {
	partner: PublicProfileSummaryDto;
	approvedRequestId: string;
	fromAvailability: boolean;
}
