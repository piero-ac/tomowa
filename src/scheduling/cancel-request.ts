import { eq } from "drizzle-orm";

import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import { assertRequestPending, assertSessionNotStarted } from "./rules.js";
import {
	inSchedulingTransaction,
	lockSession,
	lockSessionRequest,
	type LockedSession,
	type SchedulingTx,
} from "./transaction.js";

export interface CancelRequestInput {
	requesterId: string;
	sessionId: string;
	requestId: string;
}

/**
 * A Requester ends their own pending Session Request before the Session
 * starts. The Session is unaffected.
 */
export function cancelRequest(
	input: CancelRequestInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);
		const pendingRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		return cancelLockedRequest(tx, session, pendingRequest, input.requesterId);
	});
}

/** Cancel Request on rows the caller has already locked. */
export async function cancelLockedRequest(
	tx: SchedulingTx,
	session: LockedSession,
	pendingRequest: SelectSessionRequest,
	requesterId: string,
): Promise<SelectSessionRequest> {
	if (pendingRequest.requesterId !== requesterId) {
		throw new ForbiddenError("Only the requester can cancel this request.");
	}

	assertSessionNotStarted(session);
	assertRequestPending(pendingRequest, "cancelled");

	const [cancelledRequest] = await tx
		.update(sessionRequests)
		.set({ status: "cancelled", updatedAt: new Date() })
		.where(eq(sessionRequests.id, pendingRequest.id))
		.returning();

	if (!cancelledRequest) {
		throw new Error("Cancelled request was not returned.");
	}

	return cancelledRequest;
}
