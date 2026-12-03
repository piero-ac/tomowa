import { z } from "zod";

import { browseAvailabilitiesQuerySchema } from "./availability.schema.js";

/** The same filters as browsing Availabilities: they pick which Availabilities match. */
export const listOwnersQuerySchema = browseAvailabilitiesQuerySchema;

export const ownerIdSchema = z.object({
	ownerId: z.uuid(),
});
