import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import {
	availabilities,
	availabilityWindows,
	type SelectAvailability,
} from "../db/schema.js";
import { ForbiddenError, NotFoundError } from "../errors/index.js";
import type { AvailabilityWindow } from "../lib/availability-window.js";
import { availabilityMessages } from "./messages.js";

export type AvailabilityTx = Parameters<
	Parameters<typeof db.transaction>[0]
>[0];

/**
 * Locks a live Availability for a change by its Owner. Throws 404 when it is
 * missing or deleted, and 403 when the actor is not its Owner.
 */
export async function lockOwnedAvailability(
	tx: AvailabilityTx,
	availabilityId: string,
	ownerId: string,
	forbiddenMessage: string,
): Promise<SelectAvailability> {
	const [availability] = await tx
		.select()
		.from(availabilities)
		.where(eq(availabilities.id, availabilityId))
		.for("update");

	if (!availability || availability.deletedAt) {
		throw new NotFoundError(availabilityMessages.availabilityNotFound);
	}

	if (availability.ownerId !== ownerId) {
		throw new ForbiddenError(forbiddenMessage);
	}

	return availability;
}

export async function insertWindows(
	tx: AvailabilityTx,
	availabilityId: string,
	windows: AvailabilityWindow[],
) {
	await tx
		.insert(availabilityWindows)
		.values(windows.map((window) => ({ ...window, availabilityId })));
}
