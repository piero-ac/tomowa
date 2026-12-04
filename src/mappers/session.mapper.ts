import type { SelectProfile, SelectSession } from "../db/schema.js";
import type {
	BookedSessionDto,
	OwnedSessionDto,
	SessionDto,
	SessionWithOwnerDto,
} from "../types/session.js";
import { meetingLinkFor } from "../visibility/meeting-link.js";
import { toPublicProfileSummaryDto } from "./profile.mapper.js";

// `endsAt` is storage for the overlap constraint; the API exposes the start
// and duration only. `availabilityId` only makes the Session unlisted.
type SessionDtoSource = Omit<SelectSession, "endsAt" | "availabilityId">;

/**
 * A Session row with its Partner (the shared Partner relation), which
 * decides with the viewer whether the Meeting Link is shown.
 */
interface SessionWithPartnerDtoSource {
	session: SessionDtoSource;
	partnerId: string | null;
}

interface SessionWithOwnerDtoSource extends SessionWithPartnerDtoSource {
	owner: SelectProfile;
}

interface OwnedSessionDtoSource extends SessionWithOwnerDtoSource {
	session: SelectSession;
	pendingRequestCount: number;
	approvedRequestCount: number;
	declinedRequestCount: number;
	cancelledRequestCount: number;
	totalRequestCount: number;
}

/** `partnerId` is `partner.id`; a booked Session always has its Partner. */
interface BookedSessionDtoSource extends SessionWithOwnerDtoSource {
	session: SelectSession;
	partnerId: string;
	partner: SelectProfile;
	approvedRequestId: string;
}

/** A Session as `viewerId` sees it; see visibility/meeting-link.ts. */
export function toSessionDto(
	{ session, partnerId }: SessionWithPartnerDtoSource,
	viewerId: string,
): SessionDto {
	return {
		sessionId: session.id,
		ownerId: session.ownerId,
		title: session.title,
		targetLanguage: session.targetLanguage,
		helpLanguage: session.helpLanguage,
		startsAt: session.startsAt.toISOString(),
		durationMinutes: session.durationMinutes,
		status: session.status,
		imageKey: session.imageKey,
		description: session.description,
		createdAt: session.createdAt.toISOString(),
		updatedAt: session.updatedAt.toISOString(),
		...meetingLinkFor(viewerId, { ...session, partnerId }),
	};
}

export function toSessionWithOwnerDto(
	source: SessionWithOwnerDtoSource,
	viewerId: string,
): SessionWithOwnerDto {
	return {
		...toSessionDto(source, viewerId),
		owner: toPublicProfileSummaryDto(source.owner),
	};
}

export function toOwnedSessionDto(
	source: OwnedSessionDtoSource,
	viewerId: string,
): OwnedSessionDto {
	return {
		...toSessionWithOwnerDto(source, viewerId),
		requestSummary: {
			pending: source.pendingRequestCount,
			approved: source.approvedRequestCount,
			declined: source.declinedRequestCount,
			cancelled: source.cancelledRequestCount,
			total: source.totalRequestCount,
		},
	};
}

export function toBookedSessionDto(
	source: BookedSessionDtoSource,
	viewerId: string,
): BookedSessionDto {
	return {
		...toSessionWithOwnerDto(source, viewerId),
		partner: toPublicProfileSummaryDto(source.partner),
		approvedRequestId: source.approvedRequestId,
		fromAvailability: source.session.availabilityId !== null,
	};
}
