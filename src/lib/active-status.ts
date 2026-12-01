import { inArray, type SQL } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSession,
	type SelectSessionRequest,
} from "../db/schema.js";

/**
 * The one definition of Active Session and Active Session Request (see
 * GLOSSARY.md). Each is a list of statuses with an in-memory check and a
 * database condition.
 *
 * The partial indexes and checks in `db/schema.ts` spell the same statuses out
 * in raw SQL, because they are part of the migrated schema.
 */

/** An Active Session is open or booked. */
export const activeSessionStatuses = [
	"open",
	"booked",
] as const satisfies readonly SelectSession["status"][];

/** An Active Session Request is pending or approved. */
export const activeSessionRequestStatuses = [
	"pending",
	"approved",
] as const satisfies readonly SelectSessionRequest["status"][];

export function isActiveSession(session: Pick<SelectSession, "status">) {
	return (activeSessionStatuses as readonly string[]).includes(session.status);
}

export function isActiveSessionRequest(
	request: Pick<SelectSessionRequest, "status">,
) {
	return (activeSessionRequestStatuses as readonly string[]).includes(
		request.status,
	);
}

/** Matches Active Sessions in a query on `sessions`. */
export function activeSessionCondition(): SQL {
	return inArray(sessions.status, [...activeSessionStatuses]);
}

/** Matches Active Session Requests in a query on `session_requests`. */
export function activeSessionRequestCondition(): SQL {
	return inArray(sessionRequests.status, [...activeSessionRequestStatuses]);
}
