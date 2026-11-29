import type { SelectSessionRequest } from "../db/schema.js";
import { ForbiddenError } from "../errors/index.js";
import {
	lockSession,
	lockSessionRequest,
	type LockedSession,
	type SchedulingTx,
} from "./transaction.js";

export interface CancelInput {
	requesterId: string;
	sessionId: string;
	requestId: string;
}

export interface LockedRequestToCancel {
	session: LockedSession;
	request: SelectSessionRequest;
}

/**
 * Shared first step of Cancel Request and Cancel Booking: locks the Session,
 * then the Session Request, and checks that the actor is its Requester.
 */
export async function lockRequestToCancel(
	tx: SchedulingTx,
	input: CancelInput,
): Promise<LockedRequestToCancel> {
	const session = await lockSession(tx, input.sessionId);
	const request = await lockSessionRequest(tx, session, input.requestId);

	if (request.requesterId !== input.requesterId) {
		throw new ForbiddenError("Only the requester can cancel this request.");
	}

	return { session, request };
}
