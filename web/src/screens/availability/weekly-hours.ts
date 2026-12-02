import type { ApiSchemas } from "@/api/client";

type AvailabilityWindow = ApiSchemas["AvailabilityWindow"];

/** ISO weekdays (1 = Monday … 7 = Sunday) with the names the editor shows. */
export const weekdays = [
	{ weekday: 1, short: "Mon", full: "Monday" },
	{ weekday: 2, short: "Tue", full: "Tuesday" },
	{ weekday: 3, short: "Wed", full: "Wednesday" },
	{ weekday: 4, short: "Thu", full: "Thursday" },
	{ weekday: 5, short: "Fri", full: "Friday" },
	{ weekday: 6, short: "Sat", full: "Saturday" },
	{ weekday: 7, short: "Sun", full: "Sunday" },
] as const;

/** Minutes after midnight for "HH:MM"; "24:00" is the end of the day. */
export function toMinutes(time: string) {
	const [hours = 0, minutes = 0] = time.split(":").map(Number);
	return hours * 60 + minutes;
}

/** "HH:MM" for minutes after midnight (1440 → "24:00"). */
export function toTime(minutes: number) {
	const hours = Math.floor(minutes / 60);
	return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Open minutes in a set of windows. A window that ends at or before it starts
 * counts as zero (the API rejects it on save).
 */
export function openMinutes(
	windows: readonly Pick<AvailabilityWindow, "startTime" | "endTime">[],
) {
	return windows.reduce(
		(total, w) =>
			total + Math.max(0, toMinutes(w.endTime) - toMinutes(w.startTime)),
		0,
	);
}

/** Hours to one decimal, as the design shows them: 120 → "2h", 150 → "2.5h". */
export function formatHours(minutes: number) {
	return `${Math.round(minutes / 6) / 10}h`;
}

/** "Asia/Tokyo" → "Tokyo", "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function timeZoneCity(timeZone: string) {
	return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}
