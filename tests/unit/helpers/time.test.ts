import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { futureQuarterHour, pastQuarterHour } from "../../helpers/time.js";

describe("test time helpers", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date("2026-08-11T09:07:23.456Z"));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("starts a future Session at midday UTC the given number of days ahead", () => {
		expect(futureQuarterHour(3).toISOString()).toBe("2026-08-14T12:00:00.000Z");
	});

	it("starts a future Session at the given UTC hour and minute", () => {
		expect(futureQuarterHour(1, 8, 45).toISOString()).toBe(
			"2026-08-12T08:45:00.000Z",
		);
	});

	it("refuses a minute off the quarter hour", () => {
		expect(() => futureQuarterHour(1, 8, 10)).toThrow();
	});

	it("gives the latest quarter hour already started", () => {
		expect(pastQuarterHour().toISOString()).toBe("2026-08-11T09:00:00.000Z");
		expect(pastQuarterHour(3).toISOString()).toBe("2026-08-11T08:30:00.000Z");
	});

	it("never gives the current instant when now is exactly on a quarter hour", () => {
		vi.setSystemTime(new Date("2026-08-11T09:15:00.000Z"));

		expect(pastQuarterHour().toISOString()).toBe("2026-08-11T09:00:00.000Z");
	});
});
