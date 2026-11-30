import type {
	SelectAvailability,
	SelectAvailabilityWindow,
	SelectProfile,
} from "../db/schema.js";
import type {
	AvailabilityDto,
	AvailabilityWindowDto,
} from "../types/availability.js";
import { toPublicProfileSummaryDto } from "./profile.mapper.js";

function toLocalTime(minutes: number) {
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;

	return `${String(hours).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

export function toAvailabilityWindowDto(
	window: SelectAvailabilityWindow,
): AvailabilityWindowDto {
	return {
		weekday: window.weekday,
		startTime: toLocalTime(window.startMinute),
		endTime: toLocalTime(window.endMinute),
	};
}

export function toAvailabilityDto(
	source: {
		availability: SelectAvailability;
		owner: SelectProfile;
		windows: SelectAvailabilityWindow[];
	},
	includeMeetingLink: boolean,
): AvailabilityDto {
	const { availability, owner, windows } = source;

	return {
		availabilityId: availability.id,
		ownerId: availability.ownerId,
		owner: toPublicProfileSummaryDto(owner),
		timezone: owner.timezone,
		targetLanguage: availability.targetLanguage,
		helpLanguage: availability.helpLanguage,
		description: availability.description,
		allowedDurations: availability.allowedDurations,
		minimumNoticeHours: availability.minimumNoticeHours,
		windows: windows.map(toAvailabilityWindowDto),
		createdAt: availability.createdAt.toISOString(),
		updatedAt: availability.updatedAt.toISOString(),
		...(includeMeetingLink ? { meetingLink: availability.meetingLink } : {}),
	};
}
