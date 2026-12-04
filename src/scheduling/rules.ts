import { type SelectSession, type SelectSessionRequest } from "../db/schema.js";
import { BadRequestError, ConflictError } from "../errors/index.js";
import { isActiveSession } from "../lib/active-status.js";
import type { CommitmentRange } from "../lib/commitment-range.js";
import { getCommitmentsBetween } from "../repositories/commitments.repository.js";
import {
	requestNotPendingMessage,
	schedulingMessages,
	sessionNotActiveMessage,
	type InactiveSessionAction,
	type PendingRequestAction,
} from "./messages.js";
import type { Proposal, SchedulingTx } from "./transaction.js";

export function hasStarted(session: SelectSession) {
	return session.startsAt <= new Date();
}

/** publish, and update when the start time changes. */
export function assertStartsInFuture(startsAt: Date) {
	if (startsAt <= new Date()) {
		throw new BadRequestError(schedulingMessages.startTimeNotInFuture);
	}
}

/**
 * A person's Commitments never overlap (ADR-0005): the Active Sessions they
 * own, plus the booked Sessions where they hold the approved Session Request.
 * Ranges are half-open, so back-to-back Sessions are fine. Pending requests
 * are never Commitments.
 *
 * Used by publish and update (the Owner), request (the Requester, as early
 * feedback) and approve (the Requester, re-checked). Callers that give the
 * person a new Commitment must hold that person's Profile lock first
 * (`lockProfiles`), because no constraint covers the Partner side. The
 * exclusion constraint still guards the Owner side.
 */
export async function assertNoOverlappingCommitment(
	tx: SchedulingTx,
	personId: string,
	range: CommitmentRange,
	options: { excludeSessionId?: string; message?: string } = {},
) {
	const overlapping = await getCommitmentsBetween(personId, range, tx, {
		excludeSessionId: options.excludeSessionId,
	});

	if (overlapping.length > 0) {
		throw new ConflictError(
			options.message ?? schedulingMessages.activeSessionOverlaps,
		);
	}
}

/** Cancel Request, Cancel Booking, Cancel Session, setting the Meeting Link. */
export function assertSessionNotStarted(session: SelectSession) {
	if (hasStarted(session)) {
		throw new ConflictError(schedulingMessages.sessionStarted);
	}
}

/** Decline and Cancel Request on a proposal: refused once its time starts. */
export function assertProposalNotStarted(proposal: Proposal) {
	if (proposal.proposedStartsAt <= new Date()) {
		throw new ConflictError(schedulingMessages.proposedTimeStarted);
	}
}

/** request, approve, Decline. */
export function assertSessionOpenAndNotStarted(session: SelectSession) {
	if (session.status !== "open") {
		throw new ConflictError(schedulingMessages.sessionNotOpen);
	}

	assertSessionNotStarted(session);
}

/** update, Cancel Session: refused once the Session is no longer Active. */
export function assertSessionActive(
	session: SelectSession,
	action: InactiveSessionAction,
) {
	if (!isActiveSession(session)) {
		throw new ConflictError(sessionNotActiveMessage(action));
	}
}

/** approve, Decline, Cancel Request. */
export function assertRequestPending(
	request: SelectSessionRequest,
	action: PendingRequestAction,
) {
	if (request.status !== "pending") {
		throw new ConflictError(requestNotPendingMessage(action));
	}
}

/** Cancel Booking: the request is approved and the Session booked. */
export function assertBooked(
	session: SelectSession,
	request: SelectSessionRequest,
) {
	if (request.status !== "approved") {
		throw new ConflictError(schedulingMessages.requestNotApproved);
	}

	if (session.status !== "booked") {
		throw new ConflictError(schedulingMessages.sessionNotBooked);
	}
}
