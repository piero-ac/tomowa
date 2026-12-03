import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { queryKeys } from "../query-keys";
import { useRefreshAfterSchedulingWrite } from "./scheduling-writes";

/**
 * Owners with an Availability in these languages (`GET /api/owners`), one
 * page at a time: `fetchNextPage()` loads the next page while `hasNextPage`.
 */
export function useMatchingOwners(filters: {
	targetLanguage: string;
	helpLanguage: string;
}) {
	const api = useApi();
	return useInfiniteQuery({
		queryKey: queryKeys.matchingOwners(filters),
		queryFn: async ({ pageParam }) =>
			unwrap(
				await api.GET("/api/owners", {
					params: {
						query: { ...filters, ...(pageParam && { cursor: pageParam }) },
					},
				}),
			),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (page) => page.nextCursor ?? undefined,
	});
}

/** One Owner's public Profile and their Availability, if they have one. */
export function useOwnerAvailabilities(ownerId: string) {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.ownerAvailabilities(ownerId),
		queryFn: async () =>
			unwrap(
				await api.GET("/api/owners/{ownerId}/availabilities", {
					params: { path: { ownerId } },
				}),
			),
	});
}

/** The Openings of an Availability over the next 4 weeks, per allowed length. */
export function useOpenings(availabilityId: string) {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.openings(availabilityId),
		queryFn: async () =>
			unwrap(
				await api.GET("/api/availabilities/{availabilityId}/openings", {
					params: { path: { availabilityId } },
				}),
			),
	});
}

/**
 * Proposes a Session at an Opening (`POST /api/availabilities/{id}/requests`).
 * Whatever happens, it refreshes what scheduling writes change, "Sent by you"
 * and the Availability's Openings among them: when the time stopped being an
 * Opening (`not_an_opening`) the viewer needs the fresh list.
 */
export function useProposeTime(availabilityId: string) {
	const api = useApi();
	const refresh = useRefreshAfterSchedulingWrite();
	return useMutation({
		mutationFn: async (body: ApiSchemas["CreateProposalBody"]) =>
			unwrap(
				await api.POST("/api/availabilities/{availabilityId}/requests", {
					params: { path: { availabilityId } },
					body,
				}),
			),
		onSettled: refresh,
	});
}
