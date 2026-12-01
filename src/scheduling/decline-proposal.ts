import { eq } from "drizzle-orm";

import { findAvailability } from "../availability/index.js";
import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { assertProposalNotStarted, assertRequestPending } from "./rules.js";
import { inSchedulingTransaction, lockProposal } from "./transaction.js";

export interface DeclineProposalInput {
	ownerId: string;
	availabilityId: string;
	requestId: string;
}

/**
 * Decline for a proposal: the Owner turns down a pending proposal in their
 * Availability before its proposed time starts. Works on a deleted Availability too: its pending
 * proposals are left untouched by the delete.
 */
export function declineProposal(
	input: DeclineProposalInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		// The Owner never changes, so the Availability needs no lock.
		const availability = await findAvailability(tx, input.availabilityId);

		if (availability.ownerId !== input.ownerId) {
			throw new ForbiddenError(
				"Only the Availability owner can decline requests.",
			);
		}

		const proposal = await lockProposal(
			tx,
			input.availabilityId,
			input.requestId,
		);

		assertRequestPending(proposal, "declined");
		assertProposalNotStarted(proposal);

		const now = new Date();

		const [declined] = await tx
			.update(sessionRequests)
			.set({ status: "declined", respondedAt: now, updatedAt: now })
			.where(eq(sessionRequests.id, proposal.id))
			.returning();

		if (!declined) {
			throw new Error("Declined proposal was not returned.");
		}

		return declined;
	});
}
