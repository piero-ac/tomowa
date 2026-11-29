import { and, eq, ne } from "drizzle-orm";

import {
	sessionRequests,
	sessions,
	type SelectSessionRequest,
} from "../db/schema.js";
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

export interface ApproveInput {
	ownerId: string;
	sessionId: string;
	requestId: string;
}

/**
 * The Owner approves one pending Session Request: it becomes the Booking,
 * every other pending request on the Session is Declined, and the Session is
 * booked.
 */
export function approve(input: ApproveInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId !== input.ownerId) {
			throw new ForbiddenError("Only the session owner can approve requests.");
		}

		assertSessionOpenAndNotStarted(session);

		const pendingRequest = await lockSessionRequest(
			tx,
			session,
			input.requestId,
		);

		assertRequestPending(pendingRequest, "approved");

		const now = new Date();

		const [approvedRequest] = await tx
			.update(sessionRequests)
			.set({ status: "approved", respondedAt: now, updatedAt: now })
			.where(eq(sessionRequests.id, pendingRequest.id))
			.returning();

		if (!approvedRequest) {
			throw new Error("Approved request was not returned.");
		}

		await tx
			.update(sessionRequests)
			.set({ status: "declined", respondedAt: now, updatedAt: now })
			.where(
				and(
					eq(sessionRequests.sessionId, session.id),
					eq(sessionRequests.status, "pending"),
					ne(sessionRequests.id, pendingRequest.id),
				),
			);

		await tx
			.update(sessions)
			.set({ status: "booked", updatedAt: now })
			.where(eq(sessions.id, session.id));

		return approvedRequest;
	});
}
