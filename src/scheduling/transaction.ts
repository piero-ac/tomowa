import { and, eq, inArray } from "drizzle-orm";

import { availabilityMessages } from "../availability/index.js";
import { db } from "../db/index.js";
import {
	availabilities,
	profiles,
	sessionRequests,
	sessions,
	type SelectAvailability,
	type SelectSession,
	type SelectSessionRequest,
} from "../db/schema.js";
import { NotFoundError } from "../errors/index.js";
import { translateConstraintViolation } from "./constraint-violations.js";
import { schedulingMessages } from "./messages.js";

// Lock order, the same in every Scheduling verb so two verbs never deadlock:
//
//   1. Profiles, sorted by id (`lockProfiles`), only in verbs that give
//      someone a new Commitment (publish, update of time or duration,
//      approve) and in propose. They serialise each person's Commitments,
//      which no constraint covers on the Partner side (ADR-0005), and each
//      Requester's pending proposals with one Owner.
//   2. the Availability (shared, in propose, taken by the Availability
//      module's `loadForOpenings`), so its windows can't change while a
//      proposal is checked against them,
//   3. the Session (`lockSession`),
//   4. the Session Request (`lockSessionRequest`, or `lockProposal` for a
//      proposal, which has no Session yet).
//
// A verb may skip a step but never takes an earlier one after a later one.

export type SchedulingTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

declare const locked: unique symbol;

/**
 * A Session row locked `FOR UPDATE` in the current transaction. Only
 * `lockSession` produces one and `lockSessionRequest` requires one, so the
 * lock order is always Session first, then Session Request.
 */
export type LockedSession = SelectSession & { readonly [locked]: true };

/**
 * Runs one Scheduling verb in one transaction and translates partial-unique
 * index and exclusion constraint violations into `409 Conflict` after the
 * rollback.
 */
export async function inSchedulingTransaction<T>(
	work: (tx: SchedulingTx) => Promise<T>,
): Promise<T> {
	try {
		return await db.transaction(work);
	} catch (error) {
		throw translateConstraintViolation(error);
	}
}

/**
 * Locks the Profile rows of the people about to gain a Commitment, in id
 * order. Must run before any Session or Session Request lock.
 */
export async function lockProfiles(tx: SchedulingTx, personIds: string[]) {
	const sortedIds = [...new Set(personIds)].sort();

	await tx
		.select({ id: profiles.id })
		.from(profiles)
		.where(inArray(profiles.id, sortedIds))
		.orderBy(profiles.id)
		.for("update");
}

/**
 * Locks the Owner's and the Requester's Profiles (`lockProfiles`) for a
 * verb that gives both a Commitment. The Requester is read unlocked first,
 * because Profiles come before the Session Request in the lock order; a
 * request's Requester never changes. When the request doesn't exist, only
 * the Owner is locked and the later request lock throws 404.
 */
export async function lockOwnerAndRequesterProfiles(
	tx: SchedulingTx,
	ownerId: string,
	request:
		| { requestId: string; sessionId: string }
		| { requestId: string; availabilityId: string },
) {
	const parentMatch =
		"sessionId" in request
			? eq(sessionRequests.sessionId, request.sessionId)
			: eq(sessionRequests.availabilityId, request.availabilityId);

	const [unlocked] = await tx
		.select({ requesterId: sessionRequests.requesterId })
		.from(sessionRequests)
		.where(and(eq(sessionRequests.id, request.requestId), parentMatch))
		.limit(1);

	await lockProfiles(
		tx,
		unlocked ? [ownerId, unlocked.requesterId] : [ownerId],
	);
}

/** Locks the Session row, or throws 404. */
export async function lockSession(
	tx: SchedulingTx,
	sessionId: string,
): Promise<LockedSession> {
	const [session] = await tx
		.select()
		.from(sessions)
		.where(eq(sessions.id, sessionId))
		.limit(1)
		.for("update");

	if (!session) {
		throw new NotFoundError(schedulingMessages.sessionNotFound);
	}

	return session as LockedSession;
}

/** Locks a Session Request on an already-locked Session, or throws 404. */
export async function lockSessionRequest(
	tx: SchedulingTx,
	session: LockedSession,
	requestId: string,
): Promise<SelectSessionRequest> {
	const [request] = await tx
		.select()
		.from(sessionRequests)
		.where(
			and(
				eq(sessionRequests.id, requestId),
				eq(sessionRequests.sessionId, session.id),
			),
		)
		.limit(1)
		.for("update");

	if (!request) {
		throw new NotFoundError(schedulingMessages.sessionRequestNotFound);
	}

	return request;
}

/** Reads an Availability, deleted or not, without locking it; or throws 404. */
export async function findAvailability(
	tx: SchedulingTx,
	availabilityId: string,
): Promise<SelectAvailability> {
	const [availability] = await tx
		.select()
		.from(availabilities)
		.where(eq(availabilities.id, availabilityId))
		.limit(1);

	if (!availability) {
		throw new NotFoundError(availabilityMessages.availabilityNotFound);
	}

	return availability;
}

/**
 * A proposal: a Session Request within an Availability (ADR-0006). The
 * shape check constraint on `session_requests` guarantees these fields are
 * set on every proposal row.
 */
export type Proposal = SelectSessionRequest & {
	availabilityId: string;
	proposedStartsAt: Date;
	proposedDurationMinutes: number;
};

function isProposal(request: SelectSessionRequest): request is Proposal {
	return (
		request.availabilityId !== null &&
		request.proposedStartsAt !== null &&
		request.proposedDurationMinutes !== null
	);
}

/**
 * Locks a proposal (a Session Request within an Availability), or throws
 * 404. Takes the place of `lockSession` then `lockSessionRequest` while the
 * proposal has no Session.
 */
export async function lockProposal(
	tx: SchedulingTx,
	availabilityId: string,
	requestId: string,
): Promise<Proposal> {
	const [proposal] = await tx
		.select()
		.from(sessionRequests)
		.where(
			and(
				eq(sessionRequests.id, requestId),
				eq(sessionRequests.availabilityId, availabilityId),
			),
		)
		.limit(1)
		.for("update");

	if (!proposal) {
		throw new NotFoundError(schedulingMessages.sessionRequestNotFound);
	}

	if (!isProposal(proposal)) {
		throw new Error(
			"A Session Request within an Availability lacks its proposal fields.",
		);
	}

	return proposal;
}
