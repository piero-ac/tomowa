import { and, eq } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { sessionEndsAt } from "../lib/session-time.js";
import { declineOverlappingProposals } from "./decline-overlapping-proposals.js";
import { schedulingMessages } from "./messages.js";
import {
	assertNoOverlappingCommitment,
	assertProposalNotStarted,
	assertRequestPending,
} from "./rules.js";
import {
	findAvailability,
	inSchedulingTransaction,
	lockProfiles,
	lockProposal,
} from "./transaction.js";

export interface ApproveProposalInput {
	ownerId: string;
	availabilityId: string;
	requestId: string;
}

/**
 * The Owner approves a pending proposal (ADR-0006): a booked Session is
 * created from the Availability, the proposal becomes its approved request,
 * and every other pending proposal of the Owner that overlaps it is Declined.
 * Both people gain a Commitment, so both Profiles are locked first and both
 * people's Commitments are checked again. Works on a deleted Availability
 * too: deleting leaves pending proposals untouched.
 */
export function approveProposal(
	input: ApproveProposalInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		// The Owner and the Requester never change, so both are read before
		// any lock: Profiles come first in the lock order.
		const availability = await findAvailability(tx, input.availabilityId);

		if (availability.ownerId !== input.ownerId) {
			throw new ForbiddenError(
				"Only the Availability owner can approve requests.",
			);
		}

		const [unlocked] = await tx
			.select({ requesterId: sessionRequests.requesterId })
			.from(sessionRequests)
			.where(
				and(
					eq(sessionRequests.id, input.requestId),
					eq(sessionRequests.availabilityId, input.availabilityId),
				),
			)
			.limit(1);

		await lockProfiles(
			tx,
			unlocked
				? [availability.ownerId, unlocked.requesterId]
				: [availability.ownerId],
		);

		const proposal = await lockProposal(
			tx,
			input.availabilityId,
			input.requestId,
		);

		assertRequestPending(proposal, "approved");
		assertProposalNotStarted(proposal);

		// The shape check guarantees both are set on a proposal.
		const startsAt = proposal.proposedStartsAt!;
		const durationMinutes = proposal.proposedDurationMinutes!;
		const endsAt = sessionEndsAt(startsAt, durationMinutes);

		await assertNoOverlappingCommitment(
			tx,
			availability.ownerId,
			startsAt,
			endsAt,
		);
		await assertNoOverlappingCommitment(
			tx,
			proposal.requesterId,
			startsAt,
			endsAt,
			{ message: schedulingMessages.requesterCommitmentOverlaps },
		);

		const now = new Date();

		const [createdSession] = await tx
			.insert(sessions)
			.values({
				ownerId: availability.ownerId,
				title: `${availability.targetLanguage} practice`,
				targetLanguage: availability.targetLanguage,
				helpLanguage: availability.helpLanguage,
				startsAt,
				durationMinutes,
				endsAt,
				status: "booked",
				meetingLink: availability.meetingLink,
				imageKey: null,
				description: availability.description,
				availabilityId: availability.id,
			})
			.returning({ id: sessions.id });

		if (!createdSession) {
			throw new Error("Session could not be created.");
		}

		const [approved] = await tx
			.update(sessionRequests)
			.set({
				status: "approved",
				sessionId: createdSession.id,
				respondedAt: now,
				updatedAt: now,
			})
			.where(eq(sessionRequests.id, proposal.id))
			.returning();

		if (!approved) {
			throw new Error("Approved proposal was not returned.");
		}

		await declineOverlappingProposals(
			tx,
			availability.ownerId,
			startsAt,
			endsAt,
			now,
		);

		return approved;
	});
}
