import type { Request } from "express";
import { z } from "zod";

import { BadRequestError } from "../errors/index.js";
import { availabilityIdSchema } from "../validation/availability.schema.js";

/** The `:availabilityId` route parameter, or 400. */
export function parseAvailabilityId(req: Request) {
	const result = availabilityIdSchema.safeParse(req.params);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid availability ID.",
			z.flattenError(result.error),
		);
	}

	return result.data.availabilityId;
}
