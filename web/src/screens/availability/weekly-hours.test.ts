import { formatHours, openMinutes, timeZoneCity } from "./weekly-hours";

describe("weekly hours", () => {
	it("counts a window ending at 24:00 up to the end of the day", () => {
		expect(openMinutes([{ startTime: "22:30", endTime: "24:00" }])).toBe(90);
	});

	it("counts a window that ends before it starts as no time", () => {
		expect(
			openMinutes([
				{ startTime: "10:00", endTime: "09:00" },
				{ startTime: "09:00", endTime: "09:45" },
			]),
		).toBe(45);
	});

	it("shows hours to one decimal", () => {
		expect(formatHours(0)).toBe("0h");
		expect(formatHours(120)).toBe("2h");
		expect(formatHours(150)).toBe("2.5h");
		expect(formatHours(45)).toBe("0.8h");
	});

	it("names a time zone by its city", () => {
		expect(timeZoneCity("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
	});
});
