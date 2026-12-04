import { sessions } from "../db/schema.js";
import type { CreateSessionInput } from "../types/session.js";
import { sessionEndsAt } from "../lib/session-time.js";
import { declineOverlappingProposals } from "./decline-overlapping-proposals.js";
import {
	assertNoOverlappingCommitment,
	assertStartsInFuture,
} from "./rules.js";
import { inSchedulingTransaction, lockProfiles } from "./transaction.js";

export type PublishInput = CreateSessionInput;

/**
 * An Owner publishes a new open Session, with no Meeting Link until it is
 * booked (ADR-0009). Returns the new Session's id. The
 * Session is a new Commitment, so the Owner's overlapping pending proposals
 * are Declined.
 */
export function publish(input: PublishInput): Promise<string> {
	return inSchedulingTransaction(async (tx) => {
		assertStartsInFuture(input.startsAt);

		await lockProfiles(tx, [input.ownerId]);

		const endsAt = sessionEndsAt(input.startsAt, input.durationMinutes);
		await assertNoOverlappingCommitment(tx, input.ownerId, {
			startsAt: input.startsAt,
			endsAt,
		});

		const [createdSession] = await tx
			.insert(sessions)
			.values({
				ownerId: input.ownerId,
				title: input.title,
				targetLanguage: input.targetLanguage,
				helpLanguage: input.helpLanguage,
				startsAt: input.startsAt,
				durationMinutes: input.durationMinutes,
				endsAt,
				imageKey: input.imageKey ?? null,
				description: input.description,
			})
			.returning({ id: sessions.id });

		if (!createdSession) {
			throw new Error("Session could not be created.");
		}

		await declineOverlappingProposals(tx, input.ownerId, {
			startsAt: input.startsAt,
			endsAt,
		});

		return createdSession.id;
	});
}
