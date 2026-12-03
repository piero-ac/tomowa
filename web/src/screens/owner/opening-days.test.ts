import {
	dayLabel,
	openingWindowDays,
	openingsByLocalDay,
	timeDifferenceLabel,
} from "./opening-days";

describe("Openings by local day", () => {
	it("groups UTC Openings by the viewer's local day across the end of daylight saving time", () => {
		// New York leaves daylight saving at 06:00 UTC on 2026-11-01 (UTC−4 → UTC−5).
		const days = openingsByLocalDay(
			[
				"2026-11-02T05:30:00Z", // Nov 2, 00:30 EST
				"2026-10-31T03:45:00Z", // Oct 30, 23:45 EDT
				"2026-11-01T04:30:00Z", // Nov 1, 00:30 EDT
				"2026-11-01T06:30:00Z", // Nov 1, 01:30 EST
				"2026-11-02T04:30:00Z", // Nov 1, 23:30 EST (would be Nov 2 at UTC−4)
			],
			"America/New_York",
		);

		expect(Object.fromEntries(days)).toEqual({
			"2026-10-30": ["2026-10-31T03:45:00Z"],
			"2026-11-01": [
				"2026-11-01T04:30:00Z",
				"2026-11-01T06:30:00Z",
				"2026-11-02T04:30:00Z",
			],
			"2026-11-02": ["2026-11-02T05:30:00Z"],
		});
	});

	it("puts the same instants on different days for viewers in different zones", () => {
		const startsAt = ["2026-12-03T01:00:00Z"];

		expect([...openingsByLocalDay(startsAt, "America/Lima").keys()]).toEqual([
			"2026-12-02",
		]);
		expect([...openingsByLocalDay(startsAt, "Asia/Tokyo").keys()]).toEqual([
			"2026-12-03",
		]);
	});
});

describe("the 4-week Openings window as local days", () => {
	it("runs from today to the day 4 weeks from now, each day once", () => {
		const days = openingWindowDays(
			new Date("2026-10-20T12:00:00Z"),
			"America/New_York",
		);

		expect(days[0]).toBe("2026-10-20");
		expect(days.at(-1)).toBe("2026-11-17");
		expect(days).toHaveLength(29);
		expect(days.filter((day) => day === "2026-11-01")).toHaveLength(1);
	});

	it("ends on the local day of now + 4 weeks when the clocks change in between", () => {
		// 23:30 EST on Mar 6; 4 weeks later is 00:30 EDT on Apr 4, after the
		// switch to daylight saving time on Mar 8.
		const days = openingWindowDays(
			new Date("2026-03-07T04:30:00Z"),
			"America/New_York",
		);

		expect(days[0]).toBe("2026-03-06");
		expect(days.at(-1)).toBe("2026-04-04");
		expect(days).toHaveLength(30);
	});

	it("labels a local day for the day strip", () => {
		expect(dayLabel("2026-12-03")).toEqual({
			weekday: "Thu",
			dayOfMonth: "3",
			full: "Thu, Dec 3",
		});
	});
});

describe("time difference between two zones", () => {
	const at = "2026-12-02T12:00:00Z";

	it("says how far ahead or behind the viewer another zone is", () => {
		expect(timeDifferenceLabel("Asia/Tokyo", "America/Lima", at)).toBe(
			"14 h ahead of you",
		);
		expect(timeDifferenceLabel("America/Lima", "Asia/Tokyo", at)).toBe(
			"14 h behind you",
		);
		expect(timeDifferenceLabel("Asia/Kolkata", "Asia/Tokyo", at)).toBe(
			"3 h 30 min behind you",
		);
		expect(timeDifferenceLabel("Asia/Seoul", "Asia/Tokyo", at)).toBe(
			"same time as you",
		);
	});

	it("uses each zone's offset at that instant", () => {
		expect(
			timeDifferenceLabel(
				"Europe/Madrid",
				"America/Lima",
				"2026-07-15T12:00:00Z",
			),
		).toBe("7 h ahead of you");
	});
});
