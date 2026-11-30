/** One weekly window of an Availability, in the Owner's local time. */
export interface AvailabilityWindow {
	/** ISO weekday: 1 is Monday, 7 is Sunday. */
	weekday: number;
	/** Minutes after local midnight in the Owner's time zone. */
	startMinute: number;
	/** Minutes after local midnight; 1440 is midnight at the end of that day. */
	endMinute: number;
}
