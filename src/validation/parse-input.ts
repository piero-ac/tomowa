import { z } from "zod";

import { BadRequestError } from "../errors/index.js";

/**
 * Validates request input (body, params or query) against `schema`, or throws
 * a 400 with `message` and the flattened field errors.
 */
export function parseInput<TSchema extends z.ZodType>(
	schema: TSchema,
	input: unknown,
	message: string,
): z.output<TSchema> {
	const result = schema.safeParse(input);

	if (!result.success) {
		throw new BadRequestError(message, z.flattenError(result.error));
	}

	return result.data;
}
