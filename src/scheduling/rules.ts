import { and, eq, gt, inArray, lt, ne, type SQL } from "drizzle-orm";

import {
	sessions,
	type SelectSession,
	type SelectSessionRequest,
} from "../db/schema.js";
import { BadRequestError, ConflictError } from "../errors/index.js";
import {
	requestNotPendingMessage,
	schedulingMessages,
	sessionNotActiveMessage,
	type InactiveSessionAction,
	type PendingRequestAction,
} from "./messages.js";
import type { SchedulingTx } from "./transaction.js";

export function hasStarted(session: SelectSession) {
	return session.startsAt <= new Date();
}

/** publish, and update when the start time changes. */
export function assertStartsInFuture(startsAt: Date) {
	if (startsAt <= new Date()) {
		throw new BadRequestError(schedulingMessages.startTimeNotInFuture);
	}
}

/**
 * publish, and update when the start or duration changes: an Owner's Active
 * Sessions never overlap (ADR-0005). Ranges are half-open, so back-to-back
 * Sessions are fine. The exclusion constraint catches the race this check
 * can't see.
 */
export async function assertNoOverlappingSession(
	tx: SchedulingTx,
	ownerId: string,
	startsAt: Date,
	endsAt: Date,
	excludeSessionId?: string,
) {
	const conditions: SQL[] = [
		eq(sessions.ownerId, ownerId),
		inArray(sessions.status, ["open", "booked"]),
		lt(sessions.startsAt, endsAt),
		gt(sessions.endsAt, startsAt),
	];

	if (excludeSessionId !== undefined) {
		conditions.push(ne(sessions.id, excludeSessionId));
	}

	const [overlapping] = await tx
		.select({ id: sessions.id })
		.from(sessions)
		.where(and(...conditions))
		.limit(1);

	if (overlapping) {
		throw new ConflictError(schedulingMessages.activeSessionOverlaps);
	}
}

/** Cancel Request, Cancel Booking, Cancel Session. */
export function assertSessionNotStarted(session: SelectSession) {
	if (hasStarted(session)) {
		throw new ConflictError(schedulingMessages.sessionStarted);
	}
}

/** request, approve, Decline. */
export function assertSessionOpenAndNotStarted(session: SelectSession) {
	if (session.status !== "open") {
		throw new ConflictError(schedulingMessages.sessionNotOpen);
	}

	assertSessionNotStarted(session);
}

/** update, Cancel Session: refused once the Session is cancelled or completed. */
export function assertSessionActive(
	session: SelectSession,
	action: InactiveSessionAction,
) {
	if (session.status === "cancelled" || session.status === "completed") {
		throw new ConflictError(sessionNotActiveMessage(action));
	}
}

/** approve, Decline, Cancel Request. */
export function assertRequestPending(
	request: SelectSessionRequest,
	action: PendingRequestAction,
) {
	if (request.status !== "pending") {
		throw new ConflictError(requestNotPendingMessage(action));
	}
}

/** Cancel Booking: the request is approved and the Session booked. */
export function assertBooked(
	session: SelectSession,
	request: SelectSessionRequest,
) {
	if (request.status !== "approved") {
		throw new ConflictError(schedulingMessages.requestNotApproved);
	}

	if (session.status !== "booked") {
		throw new ConflictError(schedulingMessages.sessionNotBooked);
	}
}
