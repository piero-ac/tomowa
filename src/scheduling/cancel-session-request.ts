import type { SelectSessionRequest } from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { cancelLockedBooking } from "./cancel-booking.js";
import { cancelLockedRequest } from "./cancel-request.js";
import {
	inSchedulingTransaction,
	lockSession,
	lockSessionRequest,
} from "./transaction.js";

export interface CancelSessionRequestInput {
	requesterId: string;
	sessionId: string;
	requestId: string;
}

/**
 * Entry point for the cancel endpoint. Decides from the locked request's
 * status: Cancel Request for a pending request, Cancel Booking for an
 * approved one. Any other status is a conflict.
 */
export function cancelSessionRequest(
	input: CancelSessionRequestInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);
		const lockedRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		if (lockedRequest.requesterId !== input.requesterId) {
			throw new ForbiddenError("Only the requester can cancel this request.");
		}

		switch (lockedRequest.status) {
			case "pending":
				return cancelLockedRequest(
					tx,
					session,
					lockedRequest,
					input.requesterId,
				);

			case "approved":
				return cancelLockedBooking(
					tx,
					session,
					lockedRequest,
					input.requesterId,
				);

			default:
				throw new ConflictError(
					"Only pending or approved requests can be cancelled.",
				);
		}
	});
}
