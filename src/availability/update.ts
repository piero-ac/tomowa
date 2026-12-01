import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { availabilities, availabilityWindows } from "../db/schema.js";
import { availabilityMessages } from "./messages.js";
import { insertWindows, lockOwnedAvailability } from "./transaction.js";
import type { UpdateAvailabilityInput } from "./types.js";

/**
 * Changes an Availability. New windows replace the whole set. Existing
 * Bookings and pending proposals are left untouched.
 */
export async function update(input: UpdateAvailabilityInput): Promise<void> {
	const { windows, ...fields } = input.changes;

	await db.transaction(async (tx) => {
		await lockOwnedAvailability(
			tx,
			input.availabilityId,
			input.ownerId,
			availabilityMessages.onlyOwnerCanUpdate,
		);

		await tx
			.update(availabilities)
			.set({ ...fields, updatedAt: new Date() })
			.where(eq(availabilities.id, input.availabilityId));

		if (windows) {
			await tx
				.delete(availabilityWindows)
				.where(eq(availabilityWindows.availabilityId, input.availabilityId));
			await insertWindows(tx, input.availabilityId, windows);
		}
	});
}
