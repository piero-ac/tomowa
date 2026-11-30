import { describe, expect, it } from "vitest";

import {
	isOpening,
	openings,
	type OpeningsInput,
} from "../../../src/openings/index.js";

function iso(instants: Date[]) {
	return instants.map((instant) => instant.toISOString());
}

/** Tuesday 1 December 2026, 00:00 UTC. */
const tuesdayMidnightUtc = new Date("2026-12-01T00:00:00.000Z");

/** The starts for `durationMinutes` on one UTC date ("YYYY-MM-DD"). */
function startsOn(
	result: ReturnType<typeof openings>,
	durationMinutes: number,
	utcDate: string,
) {
	const entry = result.find((item) => item.durationMinutes === durationMinutes);

	if (!entry) {
		throw new Error(`No Openings for ${durationMinutes} minutes.`);
	}

	return iso(entry.startsAt).filter((start) => start.startsWith(utcDate));
}

function input(overrides: Partial<OpeningsInput>): OpeningsInput {
	return {
		windows: [],
		timezone: "Asia/Tokyo",
		allowedDurations: [30],
		minimumNoticeHours: 0,
		commitments: [],
		now: tuesdayMidnightUtc,
		...overrides,
	};
}

describe("openings", () => {
	it("lists quarter-hour starts in every weekly window instance over 4 weeks (Asia/Tokyo, no daylight saving)", () => {
		const result = openings(
			input({
				windows: [{ weekday: 3, startMinute: 18 * 60, endMinute: 19 * 60 }],
			}),
		);

		expect(result).toHaveLength(1);
		expect(result[0]!.durationMinutes).toBe(30);
		expect(iso(result[0]!.startsAt)).toEqual([
			"2026-12-02T09:00:00.000Z",
			"2026-12-02T09:15:00.000Z",
			"2026-12-02T09:30:00.000Z",
			"2026-12-09T09:00:00.000Z",
			"2026-12-09T09:15:00.000Z",
			"2026-12-09T09:30:00.000Z",
			"2026-12-16T09:00:00.000Z",
			"2026-12-16T09:15:00.000Z",
			"2026-12-16T09:30:00.000Z",
			"2026-12-23T09:00:00.000Z",
			"2026-12-23T09:15:00.000Z",
			"2026-12-23T09:30:00.000Z",
		]);
	});

	it("lists each allowed duration and leaves out starts that can't end by the window's end", () => {
		const result = openings(
			input({
				allowedDurations: [30, 60],
				windows: [
					{ weekday: 3, startMinute: 18 * 60, endMinute: 19 * 60 },
					{ weekday: 5, startMinute: 9 * 60, endMinute: 9 * 60 + 45 },
				],
			}),
		);

		expect(result.map((item) => item.durationMinutes)).toEqual([30, 60]);
		expect(startsOn(result, 30, "2026-12-02")).toEqual([
			"2026-12-02T09:00:00.000Z",
			"2026-12-02T09:15:00.000Z",
			"2026-12-02T09:30:00.000Z",
		]);
		expect(startsOn(result, 60, "2026-12-02")).toEqual([
			"2026-12-02T09:00:00.000Z",
		]);
		expect(startsOn(result, 30, "2026-12-04")).toEqual([
			"2026-12-04T00:00:00.000Z",
			"2026-12-04T00:15:00.000Z",
		]);
		expect(startsOn(result, 60, "2026-12-04")).toEqual([]);
	});

	it("leaves out starts that overlap a Commitment but keeps ones that only touch it", () => {
		const result = openings(
			input({
				windows: [{ weekday: 3, startMinute: 18 * 60, endMinute: 20 * 60 }],
				commitments: [
					{
						startsAt: new Date("2026-12-02T09:30:00.000Z"),
						endsAt: new Date("2026-12-02T10:00:00.000Z"),
					},
				],
			}),
		);

		expect(startsOn(result, 30, "2026-12-02")).toEqual([
			"2026-12-02T09:00:00.000Z",
			"2026-12-02T10:00:00.000Z",
			"2026-12-02T10:15:00.000Z",
			"2026-12-02T10:30:00.000Z",
		]);
	});

	it("starts no sooner than the Owner's notice", () => {
		const result = openings(
			input({
				now: new Date("2026-12-01T23:30:00.000Z"),
				minimumNoticeHours: 10,
				windows: [{ weekday: 3, startMinute: 18 * 60, endMinute: 19 * 60 }],
			}),
		);

		expect(startsOn(result, 30, "2026-12-02")).toEqual([
			"2026-12-02T09:30:00.000Z",
		]);
	});

	it("starts no later than 4 weeks after now", () => {
		const result = openings(
			input({
				now: new Date("2026-12-01T09:15:00.000Z"),
				windows: [{ weekday: 2, startMinute: 18 * 60, endMinute: 19 * 60 }],
			}),
		);

		expect(startsOn(result, 30, "2026-12-01")).toEqual([
			"2026-12-01T09:15:00.000Z",
			"2026-12-01T09:30:00.000Z",
		]);
		expect(startsOn(result, 30, "2026-12-29")).toEqual([
			"2026-12-29T09:00:00.000Z",
			"2026-12-29T09:15:00.000Z",
		]);
	});

	it("skips local times that don't exist when America/New_York clocks go forward", () => {
		const result = openings(
			input({
				timezone: "America/New_York",
				now: new Date("2027-03-10T00:00:00.000Z"),
				windows: [{ weekday: 7, startMinute: 60, endMinute: 4 * 60 }],
			}),
		);

		// Sunday 14 March 2027: 02:00 to 02:59 local doesn't exist.
		expect(startsOn(result, 30, "2027-03-14")).toEqual([
			"2027-03-14T06:00:00.000Z",
			"2027-03-14T06:15:00.000Z",
			"2027-03-14T06:30:00.000Z",
			"2027-03-14T06:45:00.000Z",
			"2027-03-14T07:00:00.000Z",
			"2027-03-14T07:15:00.000Z",
			"2027-03-14T07:30:00.000Z",
		]);
		// The next Sunday is on daylight time: 01:00 local is 05:00 UTC.
		expect(startsOn(result, 30, "2027-03-21")[0]).toBe(
			"2027-03-21T05:00:00.000Z",
		);
	});

	it("uses the first occurrence of local times that happen twice when America/New_York clocks go back", () => {
		const result = openings(
			input({
				timezone: "America/New_York",
				now: new Date("2026-10-28T00:00:00.000Z"),
				allowedDurations: [60],
				windows: [{ weekday: 7, startMinute: 0, endMinute: 3 * 60 }],
			}),
		);

		// Sunday 1 November 2026: 01:00 to 01:59 local happens twice.
		expect(startsOn(result, 60, "2026-11-01")).toEqual([
			"2026-11-01T04:00:00.000Z",
			"2026-11-01T04:15:00.000Z",
			"2026-11-01T04:30:00.000Z",
			"2026-11-01T04:45:00.000Z",
			"2026-11-01T05:00:00.000Z",
			"2026-11-01T05:15:00.000Z",
			"2026-11-01T05:30:00.000Z",
			"2026-11-01T05:45:00.000Z",
			"2026-11-01T07:00:00.000Z",
		]);
	});

	it("judges fit by real time when America/New_York clocks go back inside a window", () => {
		const result = openings(
			input({
				timezone: "America/New_York",
				now: new Date("2026-10-28T00:00:00.000Z"),
				allowedDurations: [90],
				windows: [{ weekday: 7, startMinute: 30, endMinute: 2 * 60 }],
			}),
		);

		// Sunday 1 November 2026: 00:30 local (04:30 UTC) to 02:00 local
		// (07:00 UTC) lasts 2.5 real hours, so 90-minute starts run to 05:30 UTC.
		expect(startsOn(result, 90, "2026-11-01")).toEqual([
			"2026-11-01T04:30:00.000Z",
			"2026-11-01T04:45:00.000Z",
			"2026-11-01T05:00:00.000Z",
			"2026-11-01T05:15:00.000Z",
			"2026-11-01T05:30:00.000Z",
		]);
	});

	it("handles a zone whose offset isn't a whole hour (Asia/Kolkata)", () => {
		const result = openings(
			input({
				timezone: "Asia/Kolkata",
				windows: [{ weekday: 1, startMinute: 18 * 60, endMinute: 19 * 60 }],
			}),
		);

		expect(startsOn(result, 30, "2026-12-07")).toEqual([
			"2026-12-07T12:30:00.000Z",
			"2026-12-07T12:45:00.000Z",
			"2026-12-07T13:00:00.000Z",
		]);
	});

	it("treats a window ending at 24:00 as ending at local midnight", () => {
		const result = openings(
			input({
				allowedDurations: [60],
				windows: [{ weekday: 3, startMinute: 23 * 60, endMinute: 1440 }],
			}),
		);

		expect(startsOn(result, 60, "2026-12-02")).toEqual([
			"2026-12-02T14:00:00.000Z",
		]);
	});

	it("returns no starts when the Owner has no time zone", () => {
		const result = openings(
			input({
				timezone: null,
				allowedDurations: [30, 60],
				windows: [{ weekday: 3, startMinute: 18 * 60, endMinute: 19 * 60 }],
			}),
		);

		expect(result).toEqual([
			{ durationMinutes: 30, startsAt: [] },
			{ durationMinutes: 60, startsAt: [] },
		]);
	});
});

describe("isOpening", () => {
	const wednesdayEvening = input({
		allowedDurations: [30],
		windows: [{ weekday: 3, startMinute: 18 * 60, endMinute: 19 * 60 }],
	});

	it("accepts a start and duration that is an Opening", () => {
		expect(
			isOpening(wednesdayEvening, {
				startsAt: new Date("2026-12-02T09:30:00.000Z"),
				durationMinutes: 30,
			}),
		).toBe(true);
	});

	it("refuses a duration that isn't allowed", () => {
		expect(
			isOpening(wednesdayEvening, {
				startsAt: new Date("2026-12-02T09:00:00.000Z"),
				durationMinutes: 45,
			}),
		).toBe(false);
	});

	it("refuses a start outside every window", () => {
		expect(
			isOpening(wednesdayEvening, {
				startsAt: new Date("2026-12-02T10:00:00.000Z"),
				durationMinutes: 30,
			}),
		).toBe(false);
	});

	it("accepts a start that fits in real time when America/New_York clocks go back", () => {
		const fallBackNight = input({
			timezone: "America/New_York",
			now: new Date("2026-10-28T00:00:00.000Z"),
			allowedDurations: [90],
			windows: [{ weekday: 7, startMinute: 30, endMinute: 2 * 60 }],
		});

		// 01:00 local, first occurrence, ends at 01:30 local standard time,
		// before the window ends at 02:00 local (07:00 UTC).
		expect(
			isOpening(fallBackNight, {
				startsAt: new Date("2026-11-01T05:00:00.000Z"),
				durationMinutes: 90,
			}),
		).toBe(true);
	});
});
