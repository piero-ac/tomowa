import type {
	SelectAvailability,
	SelectAvailabilityWindow,
	SelectProfile,
} from "../db/schema.js";
import type { AvailabilitySummaryDto, OwnerDto } from "../types/owner.js";
import { toPublicProfileDto } from "./profile.mapper.js";

export function toAvailabilitySummaryDto(
	availability: SelectAvailability,
	windows: SelectAvailabilityWindow[],
): AvailabilitySummaryDto {
	return {
		availabilityId: availability.id,
		targetLanguage: availability.targetLanguage,
		helpLanguage: availability.helpLanguage,
		weekdays: [...new Set(windows.map((window) => window.weekday))].sort(
			(a, b) => a - b,
		),
		allowedDurations: availability.allowedDurations,
		minimumNoticeHours: availability.minimumNoticeHours,
	};
}

export function toOwnerDto(
	owner: SelectProfile,
	availabilities: AvailabilitySummaryDto[],
): OwnerDto {
	return { owner: toPublicProfileDto(owner), availabilities };
}
