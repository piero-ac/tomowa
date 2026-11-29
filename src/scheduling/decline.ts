import { eq } from "drizzle-orm";

import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import {
	assertRequestPending,
	assertSessionOpenAndNotStarted,
} from "./rules.js";
import {
	inSchedulingTransaction,
	lockSession,
	lockSessionRequest,
} from "./transaction.js";

export interface DeclineInput {
	ownerId: string;
	sessionId: string;
	requestId: string;
}

/**
 * The Owner turns down a pending Session Request on their open Session before
 * it starts.
 */
export function decline(input: DeclineInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId !== input.ownerId) {
			throw new ForbiddenError("Only the session owner can decline requests.");
		}

		assertSessionOpenAndNotStarted(session);

		const pendingRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		assertRequestPending(pendingRequest, "declined");

		const now = new Date();

		const [declinedRequest] = await tx
			.update(sessionRequests)
			.set({ status: "declined", respondedAt: now, updatedAt: now })
			.where(eq(sessionRequests.id, pendingRequest.id))
			.returning();

		if (!declinedRequest) {
			throw new Error("Declined request was not returned.");
		}

		return declinedRequest;
	});
}
