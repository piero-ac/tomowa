import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { queryKeys } from "../query-keys";

/** The signed-in Persona's Profile (`GET /api/me/profile`). */
export function useMyProfile() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.myProfile,
		queryFn: async () => unwrap(await api.GET("/api/me/profile")),
	});
}

/**
 * Saves Profile fields (`PATCH /api/me/profile`). The response becomes the
 * cached Profile; everything else is refetched, since languages drive Find
 * and the time zone drives how times are shown.
 */
export function useUpdateMyProfile() {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (body: ApiSchemas["UpdateProfileBody"]) =>
			unwrap(await api.PATCH("/api/me/profile", { body })),
		onSuccess: (profile) => {
			queryClient.setQueryData(queryKeys.myProfile, profile);
			const profileKey = JSON.stringify(queryKeys.myProfile);
			void queryClient.invalidateQueries({
				predicate: (query) => JSON.stringify(query.queryKey) !== profileKey,
			});
		},
	});
}
