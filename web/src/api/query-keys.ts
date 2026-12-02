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
	/** `GET /api/sessions`: upcoming published open Sessions. */
	openSessions: ["sessions", "open"],
	/** `GET /api/me/session-requests`: every request the viewer has sent. */
	mySessionRequests: ["me", "session-requests"],
} as const;
