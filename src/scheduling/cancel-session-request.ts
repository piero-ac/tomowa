import type { SelectSessionRequest } from "../db/schema.js";
import { ConflictError } from "../errors/index.js";
import { cancelLockedBooking } from "./cancel-booking.js";
import { cancelLockedRequest } from "./cancel-request.js";
import {
	lockRequestToCancel,
	type CancelInput,
} from "./lock-request-to-cancel.js";
import { inSchedulingTransaction } from "./transaction.js";

export type CancelSessionRequestInput = CancelInput;

/**
 * Entry point for the cancel endpoint. Decides from the locked request's
 * status: Cancel Request for a pending request, Cancel Booking for an
 * approved one. Any other status is a conflict.
 */
export function cancelSessionRequest(
	input: CancelSessionRequestInput,
): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const { session, request } = await lockRequestToCancel(tx, input);

		switch (request.status) {
			case "pending":
				return cancelLockedRequest(tx, session, request);

			case "approved":
				return cancelLockedBooking(tx, session, request);

			default:
				throw new ConflictError(
					"Only pending or approved requests can be cancelled.",
				);
		}
	});
}
