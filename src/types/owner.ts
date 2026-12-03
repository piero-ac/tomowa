import type { AvailabilityDto } from "./availability.js";
import type { PublicProfileDto } from "./profile.js";

/** What a matching Availability offers, without its times or Meeting Link. */
export interface AvailabilitySummaryDto {
	availabilityId: string;
	targetLanguage: string;
	helpLanguage: string;
	/** ISO weekdays (1 is Monday) covered by its windows, ascending. */
	weekdays: number[];
	allowedDurations: number[];
	minimumNoticeHours: number;
}

/** One Owner's public Profile and all of their live Availabilities. */
export interface OwnerAvailabilitiesDto {
	owner: PublicProfileDto;
	/** Oldest first, never with a Meeting Link. */
	availabilities: AvailabilityDto[];
}

export interface OwnerDto {
	owner: PublicProfileDto;
	availabilities: AvailabilitySummaryDto[];
}
