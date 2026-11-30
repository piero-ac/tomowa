import { and, eq, ne } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { declineOverlappingProposals } from "./decline-overlapping-proposals.js";
import { schedulingMessages } from "./messages.js";
import {
	assertNoOverlappingCommitment,
	assertRequestPending,
	assertSessionOpenAndNotStarted,
} from "./rules.js";
import {
	inSchedulingTransaction,
	lockProfiles,
	lockSession,
	lockSessionRequest,
} from "./transaction.js";

export interface ApproveInput {
	ownerId: string;
	sessionId: string;
	requestId: string;
}

/**
 * The Owner approves one pending Session Request: it becomes the Booking,
 * every other pending request on the Session is Declined, and the Session is
 * booked. The Requester gains a Commitment, so their Profile is locked first
 * and their Commitments are checked again: they may have gained an
 * overlapping one since requesting. The Owner's Profile is locked too, and
 * their pending proposals that overlap the Booking are Declined.
 */
export function approve(input: ApproveInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		// The Profile locks come before the Session lock, so the Requester is
		// read unlocked first. A request's requester never changes. The Owner
		// is the caller here; a caller who isn't the Owner is refused below.
		const [requester] = await tx
			.select({ requesterId: sessionRequests.requesterId })
			.from(sessionRequests)
			.where(
				and(
					eq(sessionRequests.id, input.requestId),
					eq(sessionRequests.sessionId, input.sessionId),
				),
			)
			.limit(1);

		await lockProfiles(
			tx,
			requester ? [input.ownerId, requester.requesterId] : [input.ownerId],
		);

		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId !== input.ownerId) {
			throw new ForbiddenError("Only the session owner can approve requests.");
		}

		const pendingRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		assertSessionOpenAndNotStarted(session);
		assertRequestPending(pendingRequest, "approved");
		await assertNoOverlappingCommitment(
			tx,
			pendingRequest.requesterId,
			session.startsAt,
			session.endsAt,
			{ message: schedulingMessages.requesterCommitmentOverlaps },
		);

		const now = new Date();

		const [approvedRequest] = await tx
			.update(sessionRequests)
			.set({ status: "approved", respondedAt: now, updatedAt: now })
			.where(eq(sessionRequests.id, pendingRequest.id))
			.returning();

		if (!approvedRequest) {
			throw new Error("Approved request was not returned.");
		}

		await tx
			.update(sessionRequests)
			.set({ status: "declined", respondedAt: now, updatedAt: now })
			.where(
				and(
					eq(sessionRequests.sessionId, session.id),
					eq(sessionRequests.status, "pending"),
					ne(sessionRequests.id, pendingRequest.id),
				),
			);

		await tx
			.update(sessions)
			.set({ status: "booked", updatedAt: now })
			.where(eq(sessions.id, session.id));

		await declineOverlappingProposals(
			tx,
			session.ownerId,
			session.startsAt,
			session.endsAt,
			now,
		);

		return approvedRequest;
	});
}
