import { localDate, utcOffsetMinutes } from "@/time-zone/time-zone";

/** How far ahead the API offers Openings (ADR-0006): 4 weeks from now. */
export const OPENINGS_WINDOW_DAYS = 28;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Openings' UTC start instants grouped by their local day ("YYYY-MM-DD") in
 * the viewer's zone, days and starts in time order.
 */
export function openingsByLocalDay(
	startsAt: string[],
	timeZone: string,
): Map<string, string[]> {
	const byDay = new Map<string, string[]>();
	const sorted = [...startsAt].sort(
		(a, b) => new Date(a).getTime() - new Date(b).getTime(),
	);
	for (const start of sorted) {
		const day = localDate(start, timeZone);
		byDay.set(day, [...(byDay.get(day) ?? []), start]);
	}
	return byDay;
}

/**
 * Every local day ("YYYY-MM-DD") the Openings window touches in the viewer's
 * zone: from today through the day that is 4 weeks from now.
 */
export function openingWindowDays(now: Date, timeZone: string): string[] {
	const first = localDate(now, timeZone);
	const last = localDate(
		new Date(now.getTime() + OPENINGS_WINDOW_DAYS * DAY_MS),
		timeZone,
	);

	// Step through calendar dates at UTC noon, where days are always 24 hours.
	const days: string[] = [];
	for (
		let day = new Date(`${first}T12:00:00Z`);
		day.toISOString().slice(0, 10) <= last;
		day = new Date(day.getTime() + DAY_MS)
	) {
		days.push(day.toISOString().slice(0, 10));
	}
	return days;
}

/** A local day's labels for the day strip: "Thu", "3" and "Thu, Dec 3". */
export function dayLabel(date: string) {
	const noon = new Date(`${date}T12:00:00Z`);
	const format = (options: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
			noon,
		);

	return {
		weekday: format({ weekday: "short" }),
		dayOfMonth: format({ day: "numeric" }),
		full: format({ weekday: "short", month: "short", day: "numeric" }),
	};
}

/**
 * How another zone's clock compares with the viewer's at an instant, e.g.
 * "14 h ahead of you", "3 h 30 min behind you" or "same time as you".
 */
export function timeDifferenceLabel(
	theirZone: string,
	yourZone: string,
	at: string | Date = new Date(),
) {
	const difference =
		utcOffsetMinutes(theirZone, at) - utcOffsetMinutes(yourZone, at);
	if (difference === 0) return "same time as you";

	const hours = Math.floor(Math.abs(difference) / 60);
	const minutes = Math.abs(difference) % 60;
	const amount = [hours && `${hours} h`, minutes && `${minutes} min`]
		.filter(Boolean)
		.join(" ");
	return `${amount} ${difference > 0 ? "ahead of you" : "behind you"}`;
}
