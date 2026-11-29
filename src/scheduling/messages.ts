// One message per shared Scheduling rule. Verb-specific messages (who is
// allowed to act) live next to the verb that throws them.
export const schedulingMessages = {
	sessionNotFound: "Session not found.",
	sessionRequestNotFound: "Session request not found.",
	sessionStarted: "Session has already started.",
	sessionNotOpen: "Session is not open.",
	activeSessionAtStartTime:
		"You already have an active session at this start time.",
	sessionAlreadyApproved: "This session already has an approved requester.",
	activeRequestExists: "You already have an active request for this session.",
} as const;

export type PendingRequestAction = "approved" | "declined" | "cancelled";

export function requestNotPendingMessage(action: PendingRequestAction) {
	return `Only pending requests can be ${action}.`;
}
