import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { schedulingMessages } from "./messages.js";
import {
	assertNoOverlappingCommitment,
	assertSessionOpenAndNotStarted,
} from "./rules.js";
import { inSchedulingTransaction, lockSession } from "./transaction.js";

export interface RequestInput {
	requesterId: string;
	sessionId: string;
	message?: string | null;
}

/**
 * A Requester submits a Session Request on someone else's Session. A pending
 * request is not a Commitment, so nothing is locked for the Requester: the
 * overlap check here is early feedback, and approve checks again under lock.
 */
export function request(input: RequestInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId === input.requesterId) {
			throw new ForbiddenError("You cannot request your own session.");
		}

		// Unlisted: its only request is the approved proposal (ADR-0006).
		if (session.availabilityId) {
			throw new ConflictError(schedulingMessages.sessionFromAvailability);
		}

		assertSessionOpenAndNotStarted(session);
		await assertNoOverlappingCommitment(
			tx,
			input.requesterId,
			session.startsAt,
			session.endsAt,
		);

		const [createdRequest] = await tx
			.insert(sessionRequests)
			.values({
				sessionId: session.id,
				requesterId: input.requesterId,
				message: input.message ?? null,
			})
			.returning();

		if (!createdRequest) {
			throw new Error("Session request was not returned.");
		}

		return createdRequest;
	});
}
