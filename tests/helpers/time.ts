import { sessionEndsAt } from "../../src/lib/session-time.js";
import { QUARTER_HOUR_MS } from "../../src/lib/time.js";

/**
 * A future Session start on a quarter hour: `daysAhead` days from today (UTC)
 * at `hour`:`minute` UTC. Give Sessions of the same Owner different days or
 * hours so they never overlap.
 */
export function futureQuarterHour(daysAhead: number, hour = 12, minute = 0) {
	if (minute % 15 !== 0) {
		throw new Error(`Minute ${minute} is not on a quarter hour.`);
	}

	const date = new Date();

	date.setUTCDate(date.getUTCDate() + daysAhead);
	date.setUTCHours(hour, minute, 0, 0);

	return date;
}

/**
 * A quarter-hour start that has already passed: the latest quarter hour
 * strictly before now, moved back by `quartersAgo - 1` further quarters.
 */
export function pastQuarterHour(quartersAgo = 1) {
	const latestStarted =
		Math.floor((Date.now() - 1) / QUARTER_HOUR_MS) * QUARTER_HOUR_MS;

	return new Date(latestStarted - (quartersAgo - 1) * QUARTER_HOUR_MS);
}

/**
 * The start and matching end of a Session, for tests that write Sessions
 * directly. `ends_at` must always match the start and duration.
 */
export function sessionTimes(startsAt: Date, durationMinutes = 30) {
	return { startsAt, endsAt: sessionEndsAt(startsAt, durationMinutes) };
}
