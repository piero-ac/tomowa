import { describe, expect, it } from "vitest";

import { isActiveSessionRequest } from "../../../src/lib/active-status.js";

describe("isActiveSessionRequest", () => {
	it.each(["pending", "approved"] as const)("is active when %s", (status) => {
		expect(isActiveSessionRequest({ status })).toBe(true);
	});

	it.each(["declined", "cancelled"] as const)(
		"is not active when %s",
		(status) => {
			expect(isActiveSessionRequest({ status })).toBe(false);
		},
	);
});
