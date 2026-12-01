import { eq } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
import {
	lockRequestToCancel,
	type CancelInput,
} from "./lock-request-to-cancel.js";
import { assertBooked, assertSessionNotStarted } from "./rules.js";
import {
	inSchedulingTransaction,
	type LockedSession,
	type SchedulingTx,
} from "./transaction.js";

export type CancelBookingInput = CancelInput;

/**
 * The Partner ends a Booking before it starts: the approved request is
 * cancelled and the Session is Reopened, or cancelled if it was created from
 * an Availability. Requests declined when the Booking was made stay declined.
 */
export function cancelBooking(
	input: CancelBookingInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const { session, request } = await lockRequestToCancel(tx, input);

		return cancelLockedBooking(tx, session, request);
	});
}

/** Cancel Booking on rows already locked and checked by `lockRequestToCancel`. */
export async function cancelLockedBooking(
	tx: SchedulingTx,
	session: LockedSession,
	approvedRequest: SelectSessionRequest,
): Promise<SelectSessionRequest> {
	assertSessionNotStarted(session);
	assertBooked(session, approvedRequest);

	const now = new Date();

	const [cancelledRequest] = await tx
		.update(sessionRequests)
		.set({ status: "cancelled", updatedAt: now })
		.where(eq(sessionRequests.id, approvedRequest.id))
		.returning();

	if (!cancelledRequest) {
		throw new Error("Cancelled request was not returned.");
	}

	// A Session created from an Availability exists only for this Booking, so
	// it is cancelled and its time becomes an Opening again. A published
	// Session is Reopened.
	await tx
		.update(sessions)
		.set({
			status: session.availabilityId ? "cancelled" : "open",
			updatedAt: now,
		})
		.where(eq(sessions.id, session.id));

	return cancelledRequest;
}
