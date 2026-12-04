import { eq } from "drizzle-orm";

import { sessions, type SelectSession } from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import type { UpdateSessionInput } from "../types/session.js";
import { sessionEndsAt } from "../lib/session-time.js";
import { declineOverlappingProposals } from "./decline-overlapping-proposals.js";
import { schedulingMessages } from "./messages.js";
import {
	assertNoOverlappingCommitment,
	assertSessionActive,
	assertSessionNotStarted,
	assertStartsInFuture,
} from "./rules.js";
import {
	inSchedulingTransaction,
	lockProfiles,
	lockSession,
} from "./transaction.js";

export interface UpdateInput {
	ownerId: string;
	sessionId: string;
	changes: UpdateSessionInput;
}

/**
 * The Owner updates a Session's details. The Session is locked before its
 * rules are checked, so an approval can't land between the check and the
 * write and leave a booked Session at a new start time or duration. A new
 * start or duration is a new Commitment for the Owner, so their Profile is
 * locked before the Session, and their overlapping pending proposals are
 * Declined. The Meeting Link belongs to a Booking (ADR-0009): it is set,
 * changed or cleared only while the Session is booked and hasn't started.
 */
export function update(input: UpdateInput): Promise<SelectSession> {
	return inSchedulingTransaction(async (tx) => {
		const timeChanges =
			input.changes.startsAt !== undefined ||
			input.changes.durationMinutes !== undefined;

		if (timeChanges) {
			await lockProfiles(tx, [input.ownerId]);
		}

		const session = await lockSession(tx, input.sessionId);

		if (session.ownerId !== input.ownerId) {
			throw new ForbiddenError("Only the session owner can update it.");
		}

		assertSessionActive(session, "updated");

		if (input.changes.meetingLink !== undefined) {
			if (session.status !== "booked") {
				throw new ConflictError(schedulingMessages.sessionNotBooked);
			}

			assertSessionNotStarted(session);
		}

		if (input.changes.startsAt !== undefined) {
			if (session.status === "booked") {
				throw new ConflictError(schedulingMessages.bookedStartTimeLocked);
			}

			assertStartsInFuture(input.changes.startsAt);
		}

		if (
			input.changes.durationMinutes !== undefined &&
			session.status === "booked"
		) {
			throw new ConflictError(schedulingMessages.bookedDurationLocked);
		}

		const startsAt = input.changes.startsAt ?? session.startsAt;
		const durationMinutes =
			input.changes.durationMinutes ?? session.durationMinutes;
		const endsAt = sessionEndsAt(startsAt, durationMinutes);

		if (timeChanges) {
			await assertNoOverlappingCommitment(
				tx,
				session.ownerId,
				{ startsAt, endsAt },
				{ excludeSessionId: session.id },
			);
		}

		const [updatedSession] = await tx
			.update(sessions)
			.set({ ...input.changes, endsAt, updatedAt: new Date() })
			.where(eq(sessions.id, session.id))
			.returning();

		if (!updatedSession) {
			throw new Error("Updated session was not returned.");
		}

		if (timeChanges) {
			await declineOverlappingProposals(tx, session.ownerId, {
				startsAt,
				endsAt,
			});
		}

		return updatedSession;
	});
}
