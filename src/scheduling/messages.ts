import { MAX_PENDING_PROPOSALS_PER_OWNER } from "./limits.js";

// One message per shared Scheduling rule. Verb-specific messages (who is
// allowed to act) live next to the verb that throws them.
export const schedulingMessages = {
	sessionNotFound: "Session not found.",
	sessionRequestNotFound: "Session request not found.",
	sessionStarted: "Session has already started.",
	sessionNotOpen: "Session is not open.",
	sessionNotBooked: "Session is no longer booked.",
	requestNotApproved: "Request is no longer approved.",
	startTimeNotInFuture: "Session must start in the future.",
	bookedStartTimeLocked: "A booked session's start time cannot be changed.",
	bookedDurationLocked: "A booked session's duration cannot be changed.",
	activeSessionOverlaps: "You already have an active session during this time.",
	requesterCommitmentOverlaps:
		"The requester already has a session during this time.",
	sessionAlreadyApproved: "This session already has a Partner.",
	activeRequestExists: "You already have an active request for this session.",
	availabilityDeleted: "This Availability has been deleted.",
	notAnOpening: "That time is not an Opening.",
	tooManyPendingProposals: `You already have ${MAX_PENDING_PROPOSALS_PER_OWNER} pending requests with this owner.`,
	proposedTimeStarted: "The proposed time has already started.",
	meetingLinkUsed: "This meeting link was already used for another session.",
	sessionFromAvailability:
		"Sessions created from an Availability cannot be requested.",
} as const;

export type PendingRequestAction = "approved" | "declined" | "cancelled";

export function requestNotPendingMessage(action: PendingRequestAction) {
	return `Only pending requests can be ${action}.`;
}

export type InactiveSessionAction = "cancelled" | "updated";

export function sessionNotActiveMessage(action: InactiveSessionAction) {
	return `Cancelled or completed sessions cannot be ${action}.`;
}
