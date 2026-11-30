export interface AvailabilityWindowInput {
	/** ISO weekday: 1 is Monday, 7 is Sunday. */
	weekday: number;
	/** Minutes after local midnight in the Owner's time zone. */
	startMinute: number;
	endMinute: number;
}

export interface AvailabilityFields {
	targetLanguage: string;
	helpLanguage: string;
	meetingLink: string;
	description: string;
	allowedDurations: number[];
	minimumNoticeHours: number;
	windows: AvailabilityWindowInput[];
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
