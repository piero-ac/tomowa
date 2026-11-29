import { eq } from "drizzle-orm";

import { sessionRequests, type SelectSessionRequest } from "../db/schema.js";
import {
	lockRequestToCancel,
	type CancelInput,
} from "./lock-request-to-cancel.js";
import { assertRequestPending, assertSessionNotStarted } from "./rules.js";
import {
	inSchedulingTransaction,
	type LockedSession,
	type SchedulingTx,
} from "./transaction.js";

export type CancelRequestInput = CancelInput;

/**
 * A Requester ends their own pending Session Request before the Session
 * starts. The Session is unaffected.
 */
export function cancelRequest(
	input: CancelRequestInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const { session, request } = await lockRequestToCancel(tx, input);

		return cancelLockedRequest(tx, session, request);
	});
}

/** Cancel Request on rows already locked and checked by `lockRequestToCancel`. */
export async function cancelLockedRequest(
	tx: SchedulingTx,
	session: LockedSession,
	pendingRequest: SelectSessionRequest,
): Promise<SelectSessionRequest> {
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
