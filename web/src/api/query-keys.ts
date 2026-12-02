/**
 * TanStack Query keys, in one place so writes can invalidate what they affect
 * (e.g. `queryClient.invalidateQueries({ queryKey: queryKeys.myProfile })`).
 */
export const queryKeys = {
	myProfile: ["me", "profile"],
	/** Every `GET /api/owners` list, whatever its filters. */
	owners: ["owners"],
	matchingOwners: (filters: { targetLanguage: string; helpLanguage: string }) =>
		["owners", filters] as const,
	/** One Owner's Profile and Availabilities (the Owner page). */
	ownerAvailabilities: (ownerId: string) =>
		["owners", ownerId, "availabilities"] as const,
	/** The Openings of one Availability, every allowed length. */
	openings: (availabilityId: string) =>
		["availabilities", availabilityId, "openings"] as const,
} as const;
