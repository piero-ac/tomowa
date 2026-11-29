import { eq } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { assertSessionNotStarted } from "./rules.js";
import {
	inSchedulingTransaction,
	lockSession,
	lockSessionRequest,
	type LockedSession,
	type SchedulingTx,
} from "./transaction.js";

export interface CancelBookingInput {
	requesterId: string;
	sessionId: string;
	requestId: string;
}

/**
 * The Partner ends a Booking before it starts: the approved request is
 * cancelled and the Session is Reopened. Requests declined when the Booking
 * was made stay declined.
 */
export function cancelBooking(
	input: CancelBookingInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);
		const approvedRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		return cancelLockedBooking(tx, session, approvedRequest, input.requesterId);
	});
}

/** Cancel Booking on rows the caller has already locked. */
export async function cancelLockedBooking(
	tx: SchedulingTx,
	session: LockedSession,
	approvedRequest: SelectSessionRequest,
	requesterId: string,
): Promise<SelectSessionRequest> {
	if (approvedRequest.requesterId !== requesterId) {
		throw new ForbiddenError("Only the requester can cancel this booking.");
	}

	assertSessionNotStarted(session);

	if (approvedRequest.status !== "approved") {
		throw new ConflictError("Request is no longer approved.");
	}

	if (session.status !== "booked") {
		throw new ConflictError("Session is no longer booked.");
	}

	const now = new Date();

	const [cancelledRequest] = await tx
		.update(sessionRequests)
		.set({ status: "cancelled", updatedAt: now })
		.where(eq(sessionRequests.id, approvedRequest.id))
		.returning();

	if (!cancelledRequest) {
		throw new Error("Cancelled request was not returned.");
	}

	await tx
		.update(sessions)
		.set({ status: "open", updatedAt: now })
		.where(eq(sessions.id, session.id));

	return cancelledRequest;
}
