import { and, asc, eq, gt, inArray, lt, ne, or, type SQL } from "drizzle-orm";

import { db } from "../db/index.js";
import { sessionRequests, sessions } from "../db/schema.js";
import { activeSessionCondition } from "../lib/active-status.js";
import type { CommitmentRange } from "../lib/commitment-range.js";

/** `db`, or a transaction (for example a Scheduling transaction). */
export type CommitmentsExecutor = Pick<typeof db, "select">;

/**
 * A person's Commitments (ADR-0005) that overlap `range`: the Active
 * Sessions they own, plus the booked Sessions where they hold the approved
 * Session Request. Sorted by start. `excludeSessionId` leaves one Session
 * out, for a Session whose own time is changing.
 *
 * The one definition of the Commitments query: Openings and the Scheduling
 * overlap rule (`assertNoOverlappingCommitment`) both use it.
 */
export async function getCommitmentsBetween(
	personId: string,
	range: CommitmentRange,
	executor: CommitmentsExecutor = db,
	options: { excludeSessionId?: string } = {},
): Promise<CommitmentRange[]> {
	const partnerSessionIds = executor
		.select({ sessionId: sessionRequests.sessionId })
		.from(sessionRequests)
		.where(
			and(
				eq(sessionRequests.requesterId, personId),
				eq(sessionRequests.status, "approved"),
			),
		);

	const conditions: SQL[] = [
		activeSessionCondition(),
		lt(sessions.startsAt, range.endsAt),
		gt(sessions.endsAt, range.startsAt),
		or(
			eq(sessions.ownerId, personId),
			inArray(sessions.id, partnerSessionIds),
		)!,
	];

	if (options.excludeSessionId !== undefined) {
		conditions.push(ne(sessions.id, options.excludeSessionId));
	}

	return executor
		.select({ startsAt: sessions.startsAt, endsAt: sessions.endsAt })
		.from(sessions)
		.where(and(...conditions))
		.orderBy(asc(sessions.startsAt));
}
