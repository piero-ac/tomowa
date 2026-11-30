import { eq } from "drizzle-orm";

import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { assertProposalNotStarted, assertRequestPending } from "./rules.js";
import { inSchedulingTransaction, lockProposal } from "./transaction.js";

export interface CancelProposalInput {
	requesterId: string;
	availabilityId: string;
	requestId: string;
}

/**
 * Entry point for the cancel endpoint on a proposal: Cancel Request on a
 * pending proposal before its proposed time starts. Any other status is a
 * conflict.
 */
export function cancelProposal(
	input: CancelProposalInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const proposal = await lockProposal(
			tx,
			input.availabilityId,
			input.requestId,
		);

		if (proposal.requesterId !== input.requesterId) {
			throw new ForbiddenError("Only the requester can cancel this request.");
		}

		assertRequestPending(proposal, "cancelled");
		assertProposalNotStarted(proposal);

		const [cancelled] = await tx
			.update(sessionRequests)
			.set({ status: "cancelled", updatedAt: new Date() })
			.where(eq(sessionRequests.id, proposal.id))
			.returning();

		if (!cancelled) {
			throw new Error("Cancelled proposal was not returned.");
		}

		return cancelled;
	});
}
