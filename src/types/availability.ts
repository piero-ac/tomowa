import type { PublicProfileSummaryDto } from "./profile.js";

export interface CreateAvailabilityResponseDto {
	availabilityId: string;
}

export interface AvailabilityWindowDto {
	/** ISO weekday: 1 is Monday, 7 is Sunday. */
	weekday: number;
	/** Local "HH:MM" in the Owner's time zone. */
	startTime: string;
	/** Local "HH:MM"; "24:00" is the end of the day. */
	endTime: string;
}

export interface AvailabilityDto {
	availabilityId: string;
	ownerId: string;
	owner: PublicProfileSummaryDto;
	/** The Owner's IANA time zone, in which the windows are written. */
	timezone: string | null;
	targetLanguage: string;
	helpLanguage: string;
	description: string;
	allowedDurations: number[];
	minimumNoticeHours: number;
	windows: AvailabilityWindowDto[];
	createdAt: string;
	updatedAt: string;
	meetingLink?: string;
}

export interface OpeningsDto {
	durationMinutes: number;
	/** UTC start instants, sorted. */
	startsAt: string[];
}
