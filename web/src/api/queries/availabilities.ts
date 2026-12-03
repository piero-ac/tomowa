import {
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { type ApiSchemas, unwrap } from "../client";
import { fetchAllPages } from "../pagination";
import { queryKeys } from "../query-keys";

/**
 * The signed-in Owner's Availability with its Meeting Link, as a list of at
 * most one (`GET /api/me/availabilities`; an Owner has one, ADR-0008).
 */
export function useMyAvailabilities() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.myAvailabilities,
		queryFn: () =>
			fetchAllPages(async (query) =>
				unwrap(await api.GET("/api/me/availabilities", { params: { query } })),
			),
	});
}

/**
 * The Availabilities with these IDs (`GET /api/availabilities/{id}`), by ID,
 * e.g. the ones proposals were made within: a proposal carries neither its
 * Owner nor its languages.
 */
export function useAvailabilities(availabilityIds: string[]) {
	const api = useApi();
	return useQueries({
		queries: [...new Set(availabilityIds)].map((availabilityId) => ({
			queryKey: queryKeys.availability(availabilityId),
			queryFn: async () =>
				unwrap(
					await api.GET("/api/availabilities/{availabilityId}", {
						params: { path: { availabilityId } },
					}),
				),
		})),
		combine: (results) =>
			new Map(
				results.flatMap((result) =>
					result.data
						? [[result.data.availabilityId, result.data] as const]
						: [],
				),
			),
	});
}

type SaveAvailability =
	| { availabilityId?: undefined; body: ApiSchemas["CreateAvailabilityBody"] }
	| { availabilityId: string; body: ApiSchemas["UpdateAvailabilityBody"] };

/**
 * Publishes a new Availability (`POST`) or replaces an existing one's fields
 * (`PATCH`). Resolves to the Availability's ID.
 */
export function useSaveAvailability() {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		// Not destructured, so checking `availabilityId` narrows `body` too.
		mutationFn: async (save: SaveAvailability) => {
			if (save.availabilityId === undefined) {
				const created = unwrap(
					await api.POST("/api/availabilities", { body: save.body }),
				);
				return created.availabilityId;
			}
			const { availabilityId, body } = save;
			unwrap(
				await api.PATCH("/api/availabilities/{availabilityId}", {
					params: { path: { availabilityId } },
					body,
				}),
			);
			return availabilityId;
		},
		// Not awaited, so callers hear about a new Availability's ID before the
		// refetched list includes it (the Availability screen keeps its editor).
		onSuccess: () => {
			void queryClient.invalidateQueries({
				queryKey: queryKeys.myAvailabilities,
			});
		},
	});
}

/**
 * Deletes the Owner's Availability (`DELETE`). Resolves once the
 * list has been refetched without it.
 */
export function useDeleteAvailability() {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (availabilityId: string) => {
			unwrap(
				await api.DELETE("/api/availabilities/{availabilityId}", {
					params: { path: { availabilityId } },
				}),
			);
		},
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.myAvailabilities }),
	});
}
