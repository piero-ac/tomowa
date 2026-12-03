import type { SelectProfile, SelectSession } from "../db/schema.js";
import type {
	BookedSessionDto,
	OwnedSessionDto,
	SessionDto,
	SessionWithOwnerDto,
} from "../types/session.js";
import { toPublicProfileSummaryDto } from "./profile.mapper.js";

// `endsAt` is storage for the overlap constraint; the API exposes the start
// and duration only. `availabilityId` only makes the Session unlisted.
interface SessionDtoSource extends Omit<
	SelectSession,
	"meetingLink" | "endsAt" | "availabilityId"
> {
	meetingLink?: string | null;
}

interface SessionWithOwnerDtoSource {
	session: SessionDtoSource;
	owner: SelectProfile;
}

interface FullSessionWithOwnerDtoSource {
	session: SelectSession;
	owner: SelectProfile;
}

interface OwnedSessionDtoSource extends FullSessionWithOwnerDtoSource {
	pendingRequestCount: number;
	approvedRequestCount: number;
	declinedRequestCount: number;
	cancelledRequestCount: number;
	totalRequestCount: number;
}

interface BookedSessionDtoSource extends FullSessionWithOwnerDtoSource {
	partner: SelectProfile;
	approvedRequestId: string;
}

/** Whether the response shows the Session's Meeting Link. */
export interface SessionDtoOptions {
	includeMeetingLink?: boolean;
}

export function toSessionDto(
	session: SessionDtoSource,
	{ includeMeetingLink = false }: SessionDtoOptions = {},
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
		// A link the viewer may see but the Owner hasn't added yet is `null`.
		...(includeMeetingLink ? { meetingLink: session.meetingLink ?? null } : {}),
	};
}

export function toSessionWithOwnerDto(
	source: SessionWithOwnerDtoSource,
	options: SessionDtoOptions = {},
): SessionWithOwnerDto {
	return {
		...toSessionDto(source.session, options),
		owner: toPublicProfileSummaryDto(source.owner),
	};
}

export function toOwnedSessionDto(
	source: OwnedSessionDtoSource,
): OwnedSessionDto {
	return {
		...toSessionWithOwnerDto(source, { includeMeetingLink: true }),
		meetingLink: source.session.meetingLink,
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
): BookedSessionDto {
	return {
		...toSessionWithOwnerDto(source, { includeMeetingLink: true }),
		meetingLink: source.session.meetingLink,
		partner: toPublicProfileSummaryDto(source.partner),
		approvedRequestId: source.approvedRequestId,
		fromAvailability: source.session.availabilityId !== null,
	};
}
