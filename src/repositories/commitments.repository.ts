import { and, asc, eq, gt, inArray, lt, or } from "drizzle-orm";

import { db } from "../db/index.js";
import { sessionRequests, sessions } from "../db/schema.js";
import type { CommitmentRange } from "../openings/index.js";

/** `db`, or a transaction (for example a Scheduling transaction). */
export type CommitmentsExecutor = Pick<typeof db, "select">;

/**
 * A person's Commitments (ADR-0005) that overlap `[from, to)`: the Active
 * Sessions they own, plus the booked Sessions where they hold the approved
 * Session Request. Sorted by start.
 */
export async function getCommitmentsBetween(
	personId: string,
	from: Date,
	to: Date,
	executor: CommitmentsExecutor = db,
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

	return executor
		.select({ startsAt: sessions.startsAt, endsAt: sessions.endsAt })
		.from(sessions)
		.where(
			and(
				inArray(sessions.status, ["open", "booked"]),
				lt(sessions.startsAt, to),
				gt(sessions.endsAt, from),
				or(
					eq(sessions.ownerId, personId),
					inArray(sessions.id, partnerSessionIds),
				),
			),
		)
		.orderBy(asc(sessions.startsAt));
}
