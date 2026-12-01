import { describe, expect, it } from "vitest";
import { z } from "zod";

import { BadRequestError } from "../../../src/errors/index.js";
import { parseInput } from "../../../src/validation/parse-input.js";

const schema = z.object({ limit: z.coerce.number().int().min(1) });

describe("parseInput", () => {
	it("returns the parsed value when the input is valid", () => {
		expect(
			parseInput(schema, { limit: "5" }, "Invalid query parameters."),
		).toEqual({ limit: 5 });
	});

	it("throws a 400 with the given message and the flattened field errors", () => {
		let thrown: unknown;

		try {
			parseInput(schema, { limit: "0" }, "Invalid query parameters.");
		} catch (error) {
			thrown = error;
		}

		expect(thrown).toBeInstanceOf(BadRequestError);
		expect(thrown).toMatchObject({
			message: "Invalid query parameters.",
			statusCode: 400,
			errors: {
				formErrors: [],
				fieldErrors: { limit: [expect.any(String)] },
			},
		});
	});
});
