import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { queryKeys } from "../query-keys";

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

/** One Owner's public Profile and all of their Availabilities. */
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
 * Refreshes "Sent by you"; whatever happens, the Availability's Openings are
 * refetched too: when the time stopped being an Opening (`not_an_opening`)
 * the viewer needs the fresh list.
 */
export function useProposeTime(availabilityId: string) {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (body: ApiSchemas["CreateProposalBody"]) =>
			unwrap(
				await api.POST("/api/availabilities/{availabilityId}/requests", {
					params: { path: { availabilityId } },
					body,
				}),
			),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.mySessionRequests }),
		onSettled: () =>
			queryClient.invalidateQueries({
				queryKey: queryKeys.openings(availabilityId),
			}),
	});
}
