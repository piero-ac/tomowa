import {
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { queryKeys } from "../query-keys";

type RequestToReview = ApiSchemas["RequestToReview"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/**
 * Pending Session Requests awaiting the viewer's decision as Owner
 * (`GET /api/me/requests-to-review`), soonest first, with their total.
 */
export function useRequestsToReview() {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.requestsToReview,
		queryFn: async () => unwrap(await api.GET("/api/me/requests-to-review")),
	});
}

// The endpoint's largest page.
const MY_REQUESTS_PAGE_LIMIT = 50;

/**
 * Every Session Request the viewer has sent (`GET /api/me/session-requests`),
 * all pages, newest first, including proposals within Availabilities. The
 * one query behind "Sent by you" and Find's already-requested state; pass
 * `select` to pick from it.
 */
export function useMySessionRequests<T = UserSessionRequest[]>(
	select?: (requests: UserSessionRequest[]) => T,
) {
	const api = useApi();
	return useQuery({
		queryKey: queryKeys.mySessionRequests,
		queryFn: async () => {
			const items: UserSessionRequest[] = [];
			let cursor: string | undefined;
			do {
				const page = unwrap(
					await api.GET("/api/me/session-requests", {
						params: {
							query: {
								limit: MY_REQUESTS_PAGE_LIMIT,
								...(cursor && { cursor }),
							},
						},
					}),
				);
				items.push(...page.items);
				cursor = page.nextCursor ?? undefined;
			} while (cursor);
			return items;
		},
		select,
	});
}

/** A pending or approved Session Request is Active (see the glossary). */
export function isActiveRequest(request: { status: string }) {
	return request.status === "pending" || request.status === "approved";
}

/**
 * The viewer's pending Session Requests whose time hasn't started, soonest
 * first, picked from their request history.
 */
export function useMyPendingRequests() {
	return useMySessionRequests((requests) => {
		const now = Date.now();
		return requests
			.filter(
				(item) =>
					item.status === "pending" && Date.parse(requestStartsAt(item)) > now,
			)
			.sort(
				(a, b) =>
					Date.parse(requestStartsAt(a)) - Date.parse(requestStartsAt(b)),
			);
	});
}

/** When the requested Session, or the proposed time, starts. */
export function requestStartsAt(request: UserSessionRequest) {
	return request.session?.startsAt ?? request.proposedStartsAt ?? "";
}

/** How long the requested Session, or the proposed time, lasts. */
export function requestDurationMinutes(request: UserSessionRequest) {
	return (
		request.session?.durationMinutes ?? request.proposedDurationMinutes ?? 0
	);
}

/**
 * The Availabilities that proposals were made within, by ID: a proposal
 * carries neither its Owner nor its languages.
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

export type Decision = "approve" | "decline";

/**
 * Approve or Decline a request to review, through its Session's or its
 * Availability's endpoint depending on its kind.
 */
export function useDecideRequest() {
	const api = useApi();
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async ({
			request,
			decision,
		}: {
			request: RequestToReview;
			decision: Decision;
		}) => {
			const { requestId, sessionId, availabilityId } = request;

			if (request.kind === "join" && sessionId) {
				const params = { path: { sessionId, requestId } };
				return decision === "approve"
					? unwrap(
							await api.POST(
								"/api/sessions/{sessionId}/requests/{requestId}/approve",
								{ params },
							),
						)
					: unwrap(
							await api.POST(
								"/api/sessions/{sessionId}/requests/{requestId}/decline",
								{ params },
							),
						);
			}

			if (request.kind === "proposal" && availabilityId) {
				const params = { path: { availabilityId, requestId } };
				return decision === "approve"
					? unwrap(
							await api.POST(
								"/api/availabilities/{availabilityId}/requests/{requestId}/approve",
								{ params },
							),
						)
					: unwrap(
							await api.POST(
								"/api/availabilities/{availabilityId}/requests/{requestId}/decline",
								{ params },
							),
						);
			}

			throw new Error(`Request ${requestId} cannot be decided.`);
		},
		onSettled: () =>
			Promise.all(
				[
					queryKeys.requestsToReview,
					queryKeys.mySessionsBooked,
					queryKeys.mySessionsCreated,
				].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
			),
	});
}

/** Cancel Request on one of the viewer's pending Session Requests. */
export function useCancelRequest() {
	const api = useApi();
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (request: UserSessionRequest) => {
			const { requestId, sessionId, availabilityId } = request;

			if (availabilityId) {
				return unwrap(
					await api.POST(
						"/api/availabilities/{availabilityId}/requests/{requestId}/cancel",
						{ params: { path: { availabilityId, requestId } } },
					),
				);
			}

			if (sessionId) {
				return unwrap(
					await api.POST(
						"/api/sessions/{sessionId}/requests/{requestId}/cancel",
						{ params: { path: { sessionId, requestId } } },
					),
				);
			}

			throw new Error(`Request ${requestId} cannot be cancelled.`);
		},
		onSettled: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.mySessionRequests }),
	});
}
