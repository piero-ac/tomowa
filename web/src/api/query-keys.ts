/**
 * TanStack Query keys, in one place so writes can invalidate what they affect
 * (e.g. `queryClient.invalidateQueries({ queryKey: queryKeys.myProfile })`).
 */
export const queryKeys = {
	myProfile: ["me", "profile"],
	myAvailabilities: ["me", "availabilities"],
	/** Every `GET /api/owners` list, whatever its filters. */
	owners: ["owners"],
	matchingOwners: (filters: { targetLanguage: string; helpLanguage: string }) =>
		["owners", filters] as const,
	/** Session Requests awaiting the viewer's decision; also drives the nav badge. */
	requestsToReview: ["me", "requests-to-review"],
	/** The viewer's own Session Requests ("Sent by you"). */
	mySessionRequests: ["me", "session-requests"],
	/** Upcoming Bookings and the viewer's Sessions, which approving changes. */
	mySessionsBooked: ["me", "sessions-booked"],
	mySessionsCreated: ["me", "sessions-created"],
	availability: (availabilityId: string) =>
		["availabilities", availabilityId] as const,
} as const;
