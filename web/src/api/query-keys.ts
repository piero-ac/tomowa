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
	/** Everything under `/api/sessions`, e.g. to refetch after a cancellation. */
	sessions: ["sessions"],
	/** One Owner's Profile and Availabilities (the Owner page). */
	ownerAvailabilities: (ownerId: string) =>
		["owners", ownerId, "availabilities"] as const,
	/** Everything under `/api/availabilities` (each Availability and its Openings). */
	availabilities: ["availabilities"],
	/** The Openings of one Availability, every allowed length. */
	openings: (availabilityId: string) =>
		["availabilities", availabilityId, "openings"] as const,
	/** `GET /api/sessions`: upcoming published open Sessions. */
	openSessions: ["sessions", "open"],
	/** Session Requests awaiting the viewer's decision; also drives the nav badge. */
	requestsToReview: ["me", "requests-to-review"],
	/**
	 * `GET /api/me/session-requests`, every page: every request the viewer has
	 * sent. Feeds "Sent by you" and Find's already-requested state.
	 */
	mySessionRequests: ["me", "session-requests"],
	/** Upcoming Bookings and the viewer's Sessions, which approving changes. */
	mySessionsBooked: ["me", "sessions-booked"],
	mySessionsCreated: ["me", "sessions-created"],
	/** `GET /api/sessions/{sessionId}/requests`: a Session's request history (Owner only). */
	sessionRequests: (sessionId: string) =>
		["sessions", sessionId, "requests"] as const,
	availability: (availabilityId: string) =>
		["availabilities", availabilityId] as const,
} as const;
