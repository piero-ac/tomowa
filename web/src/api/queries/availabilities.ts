import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { type ApiSchemas, unwrap } from "../client";
import { queryKeys } from "../query-keys";

/**
 * The signed-in Owner's Availabilities, newest first, with Meeting Links
 * (`GET /api/me/availabilities`). Only the first page (up to 50, the API's
 * maximum).
 */
export function useMyAvailabilities() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.myAvailabilities,
		queryFn: async () =>
			unwrap(
				await api.GET("/api/me/availabilities", {
					params: { query: { limit: 50 } },
				}),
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
		mutationFn: async ({ availabilityId, body }: SaveAvailability) => {
			if (availabilityId === undefined) {
				const created = unwrap(
					await api.POST("/api/availabilities", {
						body: body as ApiSchemas["CreateAvailabilityBody"],
					}),
				);
				return created.availabilityId;
			}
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
 * Deletes one of the Owner's Availabilities (`DELETE`). Resolves once the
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
