import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { availabilities } from "../db/schema.js";
import { availabilityMessages } from "./messages.js";
import { lockOwnedAvailability } from "./transaction.js";
import type { DeleteAvailabilityInput } from "./types.js";

/**
 * Soft-deletes an Availability: it leaves every listing, but proposals keep
 * their reference to it, and existing Bookings are left untouched.
 */
export async function remove(input: DeleteAvailabilityInput): Promise<void> {
	await db.transaction(async (tx) => {
		await lockOwnedAvailability(
			tx,
			input.availabilityId,
			input.ownerId,
			availabilityMessages.onlyOwnerCanDelete,
		);

		const now = new Date();

		await tx
			.update(availabilities)
			.set({ deletedAt: now, updatedAt: now })
			.where(eq(availabilities.id, input.availabilityId));
	});
}
