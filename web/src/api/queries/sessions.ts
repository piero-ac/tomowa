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
 * Every Session Request the viewer has sent (`GET /api/me/session-requests`),
 * all pages, newest first. Includes proposals within Availabilities.
 */
export function useMySessionRequests() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.mySessionRequests,
		queryFn: async () => {
			const items: ApiSchemas["UserSessionRequest"][] = [];
			let cursor: string | undefined;
			do {
				const page = unwrap(
					await api.GET("/api/me/session-requests", {
						params: { query: { limit: 50, ...(cursor && { cursor }) } },
					}),
				);
				items.push(...page.items);
				cursor = page.nextCursor ?? undefined;
			} while (cursor);
			return items;
		},
	});
}

/** A pending or approved Session Request is Active (see the glossary). */
export function isActiveRequest(request: { status: string }) {
	return request.status === "pending" || request.status === "approved";
}

/**
 * Requests to join a published Session
 * (`POST /api/sessions/{sessionId}/requests`).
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
		onSuccess: () => {
			void queryClient.invalidateQueries({
				queryKey: queryKeys.mySessionRequests,
			});
		},
	});
}
