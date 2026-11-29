import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { assertSessionOpenAndNotStarted } from "./rules.js";
import { inSchedulingTransaction, lockSession } from "./transaction.js";

export interface RequestInput {
	requesterId: string;
	sessionId: string;
	message?: string | null;
}

/** A Requester submits a Session Request on someone else's Session. */
export function request(input: RequestInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId === input.requesterId) {
			throw new ForbiddenError("You cannot request your own session.");
		}

		assertSessionOpenAndNotStarted(session);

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
