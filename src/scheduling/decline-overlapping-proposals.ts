import { and, eq, inArray, lt, sql } from "drizzle-orm";

import { availabilities, sessionRequests } from "../db/schema.js";
import type { CommitmentRange } from "../lib/commitment-range.js";
import type { SchedulingTx } from "./transaction.js";

/**
 * "Decline overlapping proposals": when an Owner gains a Commitment over
 * `range`, every pending proposal across their Availabilities
 * (deleted ones included) whose proposed time overlaps it is Declined. Ranges
 * are half-open, so a proposal that only touches the Commitment stays pending.
 *
 * Runs inside the verb that creates the Commitment (publish, update of start
 * or duration, approve and approveProposal), after that verb has locked the
 * Owner's Profile, so no new overlapping proposal can appear meanwhile.
 * Returns the ids of the Declined proposals.
 */
export async function declineOverlappingProposals(
	tx: SchedulingTx,
	ownerId: string,
	range: CommitmentRange,
	now = new Date(),
): Promise<string[]> {
	const ownerAvailabilityIds = tx
		.select({ id: availabilities.id })
		.from(availabilities)
		.where(eq(availabilities.ownerId, ownerId));

	const declined = await tx
		.update(sessionRequests)
		.set({ status: "declined", respondedAt: now, updatedAt: now })
		.where(
			and(
				eq(sessionRequests.status, "pending"),
				inArray(sessionRequests.availabilityId, ownerAvailabilityIds),
				lt(sessionRequests.proposedStartsAt, range.endsAt),
				// The proposal's end isn't stored, so it is computed here. A raw
				// `sql` parameter isn't mapped like a column value, so the start
				// is passed as an ISO string.
				sql`${sessionRequests.proposedStartsAt} + make_interval(mins => ${sessionRequests.proposedDurationMinutes}) > ${range.startsAt.toISOString()}::timestamptz`,
			),
		)
		.returning({ id: sessionRequests.id });

	return declined.map((row) => row.id);
}
