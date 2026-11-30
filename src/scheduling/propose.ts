import { and, count, eq, isNotNull } from "drizzle-orm";

import {
	availabilities,
	availabilityWindows,
	profiles,
	sessionRequests,
	type SelectSessionRequest,
} from "../db/schema.js";
import { ConflictError, ForbiddenError } from "../errors/index.js";
import { sessionEndsAt } from "../lib/session-time.js";
import { isOpening } from "../openings/index.js";
import { getCommitmentsBetween } from "../repositories/commitments.repository.js";
import { schedulingMessages } from "./messages.js";
import { assertNoOverlappingCommitment } from "./rules.js";
import {
	findAvailability,
	inSchedulingTransaction,
	lockProfiles,
} from "./transaction.js";

/** How many pending proposals a Requester may hold with one Owner. */
export const MAX_PENDING_PROPOSALS_PER_OWNER = 3;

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

		// Shared lock: the Availability's windows can't change under us.
		const [availability] = await tx
			.select()
			.from(availabilities)
			.where(eq(availabilities.id, input.availabilityId))
			.for("share");

		if (!availability || availability.deletedAt) {
			throw new ConflictError(schedulingMessages.availabilityDeleted);
		}

		const startsAt = input.startsAt;
		const endsAt = sessionEndsAt(startsAt, input.durationMinutes);

		const [[owner], windows, commitments] = await Promise.all([
			tx
				.select({ timezone: profiles.timezone })
				.from(profiles)
				.where(eq(profiles.id, ownerId)),
			tx
				.select()
				.from(availabilityWindows)
				.where(eq(availabilityWindows.availabilityId, availability.id)),
			getCommitmentsBetween(ownerId, startsAt, endsAt, tx),
		]);

		const atOpening = isOpening(
			{
				windows,
				timezone: owner?.timezone ?? null,
				allowedDurations: availability.allowedDurations,
				minimumNoticeHours: availability.minimumNoticeHours,
				commitments,
				now: new Date(),
			},
			{ startsAt, durationMinutes: input.durationMinutes },
		);

		if (!atOpening) {
			throw new ConflictError(schedulingMessages.notAnOpening);
		}

		await assertNoOverlappingCommitment(
			tx,
			input.requesterId,
			startsAt,
			endsAt,
		);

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
				availabilityId: availability.id,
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
