import { useQueryClient } from "@tanstack/react-query";

import { queryKeys } from "../query-keys";

/**
 * What any Session or Session Request write can change, in one place so
 * Approve, Decline, Cancel Request, Cancel Booking, Cancel Session,
 * requesting a Session and proposing a time all refresh the same set.
 */
const affectedBySchedulingWrites = [
	// Requests to review, which also drive the nav badge.
	queryKeys.requestsToReview,
	// "Sent by you" and Find's already-requested state.
	queryKeys.mySessionRequests,
	// Upcoming.
	queryKeys.mySessionsBooked,
	queryKeys.mySessionsCreated,
	// Open Sessions and each Session's request history.
	queryKeys.sessions,
	// Every Availability and its Openings: Bookings take time, cancelling frees it.
	queryKeys.availabilities,
];

/**
 * Returns a function that refetches everything a Session or Session Request
 * write may have changed. Use it as a mutation's `onSettled`: even a refused
 * write (e.g. a 409) means the screen's data was out of date.
 */
export function useRefreshAfterSchedulingWrite() {
	const queryClient = useQueryClient();
	return () =>
		Promise.all(
			affectedBySchedulingWrites.map((queryKey) =>
				queryClient.invalidateQueries({ queryKey }),
			),
		);
}
