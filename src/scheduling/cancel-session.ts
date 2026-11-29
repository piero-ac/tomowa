import { and, eq, inArray } from "drizzle-orm";

import { sessionRequests, sessions } from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { assertSessionNotStarted } from "./rules.js";
import { inSchedulingTransaction, lockSession } from "./transaction.js";

export interface CancelSessionInput {
	ownerId: string;
	sessionId: string;
}

/**
 * The Owner runs Cancel Session before the start time. A Session that is open
 * and never received a Session Request is removed. Otherwise the Session is
 * cancelled and every Active Session Request on it is cancelled with it.
 */
export function cancelSession(input: CancelSessionInput): Promise<void> {
	return inSchedulingTransaction(async (tx) => {
		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId !== input.ownerId) {
			throw new ForbiddenError(
				"Only the session owner can delete or cancel it.",
			);
		}

		if (session.status === "cancelled" || session.status === "completed") {
			throw new ConflictError(
				"Completed or cancelled sessions cannot be cancelled.",
			);
		}

		assertSessionNotStarted(session);

		const [anyRequest] = await tx
			.select({ id: sessionRequests.id })
			.from(sessionRequests)
			.where(eq(sessionRequests.sessionId, session.id))
			.limit(1);

		if (!anyRequest && session.status === "open") {
			await tx.delete(sessions).where(eq(sessions.id, session.id));
			return;
		}

		const now = new Date();

		await tx
			.update(sessions)
			.set({ status: "cancelled", updatedAt: now })
			.where(eq(sessions.id, session.id));

		await tx
			.update(sessionRequests)
			.set({ status: "cancelled", updatedAt: now })
			.where(
				and(
					eq(sessionRequests.sessionId, session.id),
					inArray(sessionRequests.status, ["pending", "approved"]),
				),
			);
	});
}
