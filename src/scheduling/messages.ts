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
	activeSessionOverlaps: "You already have an active session during this time.",
	requesterCommitmentOverlaps:
		"The requester already has a session during this time.",
	sessionAlreadyApproved: "This session already has a Partner.",
	activeRequestExists: "You already have an active request for this session.",
} as const;

export type PendingRequestAction = "approved" | "declined" | "cancelled";

export function requestNotPendingMessage(action: PendingRequestAction) {
	return `Only pending requests can be ${action}.`;
}

export type InactiveSessionAction = "cancelled" | "updated";

export function sessionNotActiveMessage(action: InactiveSessionAction) {
	return `Cancelled or completed sessions cannot be ${action}.`;
}
