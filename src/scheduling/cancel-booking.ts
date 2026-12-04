import { eq } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
import { assertBooked, assertSessionNotStarted } from "./rules.js";
import { type LockedSession, type SchedulingTx } from "./transaction.js";

/**
 * Cancel Booking: the Partner ends a Booking before it starts. The approved
 * request is cancelled and the Session is Reopened, or cancelled if it was
 * created from an Availability. Requests declined when the Booking was made
 * stay declined. Runs on rows already locked and checked by
 * `lockRequestToCancel`.
 */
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
	// Session is Reopened without its Meeting Link, so its next Partner gets a
	// new one (ADR-0009).
	await tx
		.update(sessions)
		.set(
			session.availabilityId
				? { status: "cancelled", updatedAt: now }
				: { status: "open", meetingLink: null, updatedAt: now },
		)
		.where(eq(sessions.id, session.id));

	return cancelledRequest;
}
