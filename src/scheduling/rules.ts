import type { SelectSession, SelectSessionRequest } from "../db/schema.js";
import { ConflictError } from "../errors/index.js";
import {
	requestNotPendingMessage,
	schedulingMessages,
	type PendingRequestAction,
} from "./messages.js";

export function hasStarted(session: SelectSession, now = new Date()) {
	return session.startsAt <= now;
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

/** approve, Decline, Cancel Request. */
export function assertRequestPending(
	request: SelectSessionRequest,
	action: PendingRequestAction,
) {
	if (request.status !== "pending") {
		throw new ConflictError(requestNotPendingMessage(action));
	}
}
