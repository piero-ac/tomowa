import {
	formatDate,
	formatTime,
	localDate,
	timeZoneLabel,
	utcOffsetLabel,
} from "./time-zone";

describe("time zone helpers", () => {
	it("labels a zone with its place and its offset at that instant, across clock changes", () => {
		expect(timeZoneLabel("America/Lima")).toBe("Lima · UTC−5");
		expect(timeZoneLabel("America/Argentina/Buenos_Aires")).toBe(
			"Buenos Aires · UTC−3",
		);
		expect(utcOffsetLabel("Asia/Kolkata")).toBe("UTC+5:30");
		expect(utcOffsetLabel("Europe/Madrid", "2026-01-15T12:00:00Z")).toBe(
			"UTC+1",
		);
		expect(utcOffsetLabel("Europe/Madrid", "2026-07-15T12:00:00Z")).toBe(
			"UTC+2",
		);
		expect(timeZoneLabel("Europe/London", "2026-01-15T12:00:00Z")).toBe(
			"London · UTC+0",
		);
		expect(timeZoneLabel("UTC")).toBe("UTC");
	});

	it("formats an instant in the given zone, not the browser's", () => {
		const instant = "2026-12-03T01:00:00Z";

		expect(formatTime(instant, "America/Lima")).toBe("8:00 pm");
		expect(formatDate(instant, "America/Lima")).toBe("Wed, Dec 2");
		expect(localDate(instant, "America/Lima")).toBe("2026-12-02");

		expect(formatTime(instant, "Asia/Tokyo")).toBe("10:00 am");
		expect(localDate(instant, "Asia/Tokyo")).toBe("2026-12-03");
	});
});
