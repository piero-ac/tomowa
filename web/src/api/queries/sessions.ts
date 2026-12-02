import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap } from "../client";
import { queryKeys } from "../query-keys";

/**
 * Upcoming published open Sessions (`GET /api/sessions`), one page at a
 * time: `fetchNextPage()` loads the next page while `hasNextPage`.
 */
export function useOpenSessions() {
	const api = useApi();
	return useInfiniteQuery({
		queryKey: queryKeys.openSessions,
		queryFn: async ({ pageParam }) =>
			unwrap(
				await api.GET("/api/sessions", {
					params: { query: pageParam ? { cursor: pageParam } : {} },
				}),
			),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (page) => page.nextCursor ?? undefined,
	});
}

/**
 * Requests to join a published Session
 * (`POST /api/sessions/{sessionId}/requests`). The viewer's requests are
 * refetched, so the new one shows in Sessions → "Sent by you".
 */
export function useRequestSession() {
	const api = useApi();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (sessionId: string) =>
			unwrap(
				await api.POST("/api/sessions/{sessionId}/requests", {
					params: { path: { sessionId } },
				}),
			),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.mySessionRequests }),
	});
}
