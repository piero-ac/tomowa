import { and, eq, type SQL } from "drizzle-orm";

import { sessionRequests, sessions } from "../db/schema.js";

/**
 * The Partner relation, the one read-side definition of it: a Session's
 * Partner holds its currently approved Session Request (ADR-0003). At most
 * one request per Session is approved (`session_requests_one_approved_idx`).
 * A former Partner's request is `cancelled`, so they are no longer Partner.
 *
 * The Commitments query and the booked Sessions list both use it.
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
