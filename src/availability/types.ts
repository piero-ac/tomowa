import type { AvailabilityWindow } from "../lib/availability-window.js";

export interface AvailabilityFields {
	targetLanguage: string;
	helpLanguage: string;
	meetingLink: string;
	description: string;
	allowedDurations: number[];
	minimumNoticeHours: number;
	windows: AvailabilityWindow[];
}

export interface CreateAvailabilityInput extends AvailabilityFields {
	ownerId: string;
}

export interface UpdateAvailabilityInput {
	ownerId: string;
	availabilityId: string;
	changes: Partial<AvailabilityFields>;
}

export interface DeleteAvailabilityInput {
	ownerId: string;
	availabilityId: string;
}
