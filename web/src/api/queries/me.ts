import { useQuery } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap } from "../client";
import { queryKeys } from "../query-keys";

/** The signed-in Persona's Profile (`GET /api/me/profile`). */
export function useMyProfile() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.myProfile,
		queryFn: async () => unwrap(await api.GET("/api/me/profile")),
	});
}
