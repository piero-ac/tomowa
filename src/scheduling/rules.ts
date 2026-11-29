import type { SelectSession, SelectSessionRequest } from "../db/schema.js";
import { BadRequestError, ConflictError } from "../errors/index.js";
import {
	requestNotPendingMessage,
	schedulingMessages,
	sessionNotActiveMessage,
	type InactiveSessionAction,
	type PendingRequestAction,
} from "./messages.js";

export function hasStarted(session: SelectSession) {
	return session.startsAt <= new Date();
}

/** publish, and update when the start time changes. */
export function assertStartsInFuture(startsAt: Date) {
	if (startsAt <= new Date()) {
		throw new BadRequestError(schedulingMessages.startTimeNotInFuture);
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
