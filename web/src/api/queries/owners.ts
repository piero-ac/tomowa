import { useInfiniteQuery } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap } from "../client";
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
