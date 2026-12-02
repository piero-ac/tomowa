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

export interface OwnerDto {
	owner: PublicProfileDto;
	availabilities: AvailabilitySummaryDto[];
}
