import { Temporal } from "temporal-polyfill";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const QUARTER_HOUR_MINUTES = 15;
const QUARTER_HOUR_MS = QUARTER_HOUR_MINUTES * MINUTE_MS;

/** How far ahead Openings reach: 4 weeks after `now`. */
export const OPENINGS_HORIZON_DAYS = 28;

export interface OpeningsWindow {
	/** ISO weekday: 1 is Monday, 7 is Sunday. */
	weekday: number;
	/** Minutes after local midnight in the Owner's time zone. */
	startMinute: number;
	/** Minutes after local midnight; 1440 is midnight at the end of that day. */
	endMinute: number;
}

/** A half-open instant range `[startsAt, endsAt)`. */
export interface CommitmentRange {
	startsAt: Date;
	endsAt: Date;
}

export interface OpeningsInput {
	windows: OpeningsWindow[];
	/** The Owner's IANA time zone. With none, there are no Openings. */
	timezone: string | null;
	allowedDurations: number[];
	minimumNoticeHours: number;
	/** The Owner's Commitments. */
	commitments: CommitmentRange[];
	now: Date;
}

export interface DurationOpenings {
	durationMinutes: number;
	/** Sorted UTC start instants. */
	startsAt: Date[];
}

/**
 * The Openings of an Availability (GLOSSARY, ADR-0006): for each allowed
 * duration, the sorted start instants that fall on a quarter hour inside a
 * window instance, end by that window's end, start no sooner than
 * `now + notice` and no later than `now + 28 days`, and don't overlap any
 * Commitment.
 *
 * Windows are expanded day by day in the Owner's zone. A local time that
 * doesn't exist that day (clocks go forward) is skipped; a local time that
 * occurs twice (clocks go back) uses its first occurrence.
 *
 * Pure: no database access and no clock; `now` is an input.
 */
export function openings(input: OpeningsInput): DurationOpenings[] {
	return input.allowedDurations.map((durationMinutes) => ({
		durationMinutes,
		startsAt: openingsForDuration(input, durationMinutes),
	}));
}

/**
 * Whether `startsAt` with `durationMinutes` is an Opening of the same inputs.
 * `propose` uses this, so browsing and proposing never disagree.
 */
export function isOpening(
	input: OpeningsInput,
	proposal: { startsAt: Date; durationMinutes: number },
): boolean {
	if (!input.allowedDurations.includes(proposal.durationMinutes)) {
		return false;
	}

	const wanted = proposal.startsAt.getTime();

	return openingsForDuration(input, proposal.durationMinutes).some(
		(start) => start.getTime() === wanted,
	);
}

function openingsForDuration(
	input: OpeningsInput,
	durationMinutes: number,
): Date[] {
	if (input.timezone === null) {
		return [];
	}

	const timezone = input.timezone;
	const nowMs = input.now.getTime();
	const earliestMs = nowMs + input.minimumNoticeHours * HOUR_MS;
	const latestMs = nowMs + OPENINGS_HORIZON_DAYS * 24 * HOUR_MS;
	const durationMs = durationMinutes * MINUTE_MS;

	const firstDay = Temporal.Instant.fromEpochMilliseconds(nowMs)
		.toZonedDateTimeISO(timezone)
		.toPlainDate()
		.subtract({ days: 1 });
	const lastDay = Temporal.Instant.fromEpochMilliseconds(latestMs)
		.toZonedDateTimeISO(timezone)
		.toPlainDate()
		.add({ days: 1 });

	const starts = new Set<number>();

	for (
		let day = firstDay;
		Temporal.PlainDate.compare(day, lastDay) <= 0;
		day = day.add({ days: 1 })
	) {
		for (const window of input.windows) {
			if (window.weekday !== day.dayOfWeek) {
				continue;
			}

			const windowEndMs = localInstantMs(day, window.endMinute, timezone);

			// Fit is judged in real time against `windowEndMs`, not in local
			// clock minutes: a window that spans a clock change is longer or
			// shorter than its clock minutes say.
			for (
				let minute = window.startMinute;
				minute < window.endMinute;
				minute += QUARTER_HOUR_MINUTES
			) {
				const startMs = existingLocalInstantMs(day, minute, timezone);

				if (
					startMs === null ||
					startMs % QUARTER_HOUR_MS !== 0 ||
					startMs < earliestMs ||
					startMs > latestMs ||
					startMs + durationMs > windowEndMs ||
					overlapsCommitment(startMs, startMs + durationMs, input.commitments)
				) {
					continue;
				}

				starts.add(startMs);
			}
		}
	}

	return [...starts].sort((a, b) => a - b).map((ms) => new Date(ms));
}

function localDateTime(day: Temporal.PlainDate, minute: number) {
	// 1440 is midnight at the end of the day.
	return day.add({ days: Math.floor(minute / 1440) }).toPlainDateTime({
		hour: Math.floor((minute % 1440) / 60),
		minute: minute % 60,
	});
}

/**
 * The instant of a local wall time, or null when that time doesn't exist
 * that day. A time that occurs twice resolves to its first occurrence.
 */
function existingLocalInstantMs(
	day: Temporal.PlainDate,
	minute: number,
	timezone: string,
): number | null {
	const local = localDateTime(day, minute);
	const zoned = local.toZonedDateTime(timezone, { disambiguation: "earlier" });

	if (Temporal.PlainDateTime.compare(zoned.toPlainDateTime(), local) !== 0) {
		return null;
	}

	return zoned.epochMilliseconds;
}

/**
 * The instant a window ends. A window end inside a clock gap resolves to
 * the instant the clocks jump to, so the window keeps its real length.
 */
function localInstantMs(
	day: Temporal.PlainDate,
	minute: number,
	timezone: string,
): number {
	return localDateTime(day, minute).toZonedDateTime(timezone, {
		disambiguation: "compatible",
	}).epochMilliseconds;
}

function overlapsCommitment(
	startMs: number,
	endMs: number,
	commitments: CommitmentRange[],
) {
	return commitments.some(
		(commitment) =>
			startMs < commitment.endsAt.getTime() &&
			endMs > commitment.startsAt.getTime(),
	);
}
