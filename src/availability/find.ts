import { and, count, eq, isNotNull } from "drizzle-orm";

import {
	availabilities,
	sessionRequests,
	type SelectAvailability,
} from "../db/schema.js";
import { NotFoundError } from "../errors/index.js";
import { availabilityMessages } from "./messages.js";
import type { AvailabilityTx } from "./transaction.js";

/**
 * Reads an Availability, deleted or not, without locking it; or throws 404.
 * Takes no lock, so a Scheduling verb may call it before its Profile locks
 * (an Availability's Owner never changes).
 */
export async function findAvailability(
	tx: AvailabilityTx,
	availabilityId: string,
): Promise<SelectAvailability> {
	const [availability] = await tx
		.select()
		.from(availabilities)
		.where(eq(availabilities.id, availabilityId))
		.limit(1);

	if (!availability) {
		throw new NotFoundError(availabilityMessages.availabilityNotFound);
	}

	return availability;
}

/**
 * Counts a Requester's pending proposals across all of one Owner's
 * Availabilities, deleted or not. Takes no lock; `propose` holds both
 * Profile locks, which serialise these proposals.
 */
export async function countPendingProposalsToOwner(
	tx: AvailabilityTx,
	people: { requesterId: string; ownerId: string },
): Promise<number> {
	const [pending] = await tx
		.select({ total: count() })
		.from(sessionRequests)
		.innerJoin(
			availabilities,
			eq(availabilities.id, sessionRequests.availabilityId),
		)
		.where(
			and(
				isNotNull(sessionRequests.availabilityId),
				eq(sessionRequests.requesterId, people.requesterId),
				eq(sessionRequests.status, "pending"),
				eq(availabilities.ownerId, people.ownerId),
			),
		);

	return pending?.total ?? 0;
}
