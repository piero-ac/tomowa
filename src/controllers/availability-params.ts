import type { Request } from "express";

import { availabilityIdSchema } from "../validation/availability.schema.js";
import { parseInput } from "../validation/parse-input.js";

/** The `:availabilityId` route parameter, or 400. */
export function parseAvailabilityId(req: Request) {
	return parseInput(
		availabilityIdSchema,
		req.params,
		"Invalid availability ID.",
	).availabilityId;
}
