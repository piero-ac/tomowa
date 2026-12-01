import { and, count, eq, isNotNull } from "drizzle-orm";

import { loadForOpenings } from "../availability/index.js";
import {
	availabilities,
	sessionRequests,
	type SelectSessionRequest,
} from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { sessionEndsAt } from "../lib/session-time.js";
import { isOpening } from "../openings/index.js";
import { MAX_PENDING_PROPOSALS_PER_OWNER } from "./limits.js";
import { schedulingMessages } from "./messages.js";
import { assertNoOverlappingCommitment } from "./rules.js";
import {
	findAvailability,
	inSchedulingTransaction,
	lockProfiles,
} from "./transaction.js";

export interface ProposeInput {
	requesterId: string;
	availabilityId: string;
	/** On a quarter hour; the caller refuses off-grid times with 400. */
	startsAt: Date;
	durationMinutes: number;
	message?: string | null;
}

/**
 * A Requester proposes a Session at an Opening of someone's Availability
 * (ADR-0006). The proposal is a pending Session Request with no Session.
 * Pending requests are not Commitments, so a Requester's proposals may
 * overlap each other; the Owner and Requester are locked so the Opening,
 * Commitment and 3-pending checks can't race each other.
 */
export function propose(input: ProposeInput): Promise<SelectSessionRequest> {
	return inSchedulingTransaction(async (tx) => {
		// The Owner never changes, so it can be read before any lock.
		const unlocked = await findAvailability(tx, input.availabilityId);

		if (unlocked.ownerId === input.requesterId) {
			throw new ForbiddenError("You cannot propose on your own Availability.");
		}

		const ownerId = unlocked.ownerId;

		await lockProfiles(tx, [ownerId, input.requesterId]);

		// Takes the shared Availability lock: its windows can't change under us.
		const loaded = await loadForOpenings(input.availabilityId, {
			now: new Date(),
			tx,
		});

		if (!loaded) {
			throw new ConflictError(schedulingMessages.availabilityDeleted);
		}

		const startsAt = input.startsAt;
		const endsAt = sessionEndsAt(startsAt, input.durationMinutes);

		const atOpening = isOpening(loaded.openingsInput, {
			startsAt,
			durationMinutes: input.durationMinutes,
		});

		if (!atOpening) {
			throw new ConflictError(schedulingMessages.notAnOpening);
		}

		await assertNoOverlappingCommitment(tx, input.requesterId, {
			startsAt,
			endsAt,
		});

		const [pending] = await tx
			.select({ total: count() })
			.from(sessionRequests)
			.innerJoin(
				availabilities,
				eq(availabilities.id, sessionRequests.availabilityId),
			)
			.where(
				and(
					isNotNull(sessionRequests.availabilityId),
					eq(sessionRequests.requesterId, input.requesterId),
					eq(sessionRequests.status, "pending"),
					eq(availabilities.ownerId, ownerId),
				),
			);

		if ((pending?.total ?? 0) >= MAX_PENDING_PROPOSALS_PER_OWNER) {
			throw new ConflictError(schedulingMessages.tooManyPendingProposals);
		}

		const [createdRequest] = await tx
			.insert(sessionRequests)
			.values({
				availabilityId: input.availabilityId,
				proposedStartsAt: startsAt,
				proposedDurationMinutes: input.durationMinutes,
				requesterId: input.requesterId,
				message: input.message ?? null,
			})
			.returning();

		if (!createdRequest) {
			throw new Error("Proposal was not returned.");
		}

		return createdRequest;
	});
}
