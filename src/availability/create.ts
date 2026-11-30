import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { availabilities, profiles } from "../db/schema.js";
import { ConflictError } from "../errors/index.js";
import { availabilityMessages } from "./messages.js";
import { insertWindows } from "./transaction.js";
import type { CreateAvailabilityInput } from "./types.js";

/**
 * Creates an Availability. Its windows are in the Owner's local time, so the
 * Owner's Profile must have a time zone.
 */
export async function create(input: CreateAvailabilityInput): Promise<string> {
	const { ownerId, windows, ...fields } = input;

	return db.transaction(async (tx) => {
		const [owner] = await tx
			.select({ timezone: profiles.timezone })
			.from(profiles)
			.where(eq(profiles.id, ownerId))
			.for("share");

		if (!owner?.timezone) {
			throw new ConflictError(availabilityMessages.timeZoneRequired);
		}

		// Written from the app clock (millisecond precision) so the keyset
		// pagination cursor round-trips exactly.
		const now = new Date();
		const [created] = await tx
			.insert(availabilities)
			.values({ ...fields, ownerId, createdAt: now, updatedAt: now })
			.returning({ id: availabilities.id });

		if (!created) {
			throw new Error("Availability insert returned no row.");
		}

		await insertWindows(tx, created.id, windows);

		return created.id;
	});
}
