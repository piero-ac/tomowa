import { and, eq, sql, type SQL } from "drizzle-orm";

import { sessionRequests, sessions } from "../db/schema.js";

/**
 * The Partner relation, the one read-side definition of it: a Session's
 * Partner holds its currently approved Session Request (ADR-0003). At most
 * one request per Session is approved (`session_requests_one_approved_idx`).
 * A former Partner's request is `cancelled`, so they are no longer Partner.
 *
 * The Commitments query, the booked Sessions list and Meeting Link
 * visibility all use it.
 */
function isApprovedRequest(): SQL {
	return eq(sessionRequests.status, "approved");
}

/** Join condition from `sessions` to the Session's approved request. */
export function approvedRequestOfSession(): SQL {
	return and(eq(sessionRequests.sessionId, sessions.id), isApprovedRequest())!;
}

/** Condition on `session_requests`: rows where `personId` is the Partner. */
export function partnerIs(personId: string): SQL {
	return and(eq(sessionRequests.requesterId, personId), isApprovedRequest())!;
}

/**
 * The Partner's id for the `sessions` row of the enclosing query, or null
 * when nobody holds an approved request. Select it wherever a Session is
 * returned, so its Meeting Link visibility can be decided.
 */
export function partnerIdOfSession(): SQL<string | null> {
	return sql<
		string | null
	>`(select ${sessionRequests.requesterId} from ${sessionRequests} where ${approvedRequestOfSession()})`;
}
