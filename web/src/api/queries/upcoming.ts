import {
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { queryKeys } from "../query-keys";
import { useMyProfile } from "./me";
import { useMySessionRequests } from "./session-requests";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];
type PublicProfile = ApiSchemas["PublicProfile"];

/** One entry in Sessions → Upcoming. */
export type UpcomingItem =
	| {
			kind: "booking";
			session: BookedSession;
			/** The viewer hosts it (Owner) or joined it (Partner). */
			role: "owner" | "partner";
			/** The approved Session Request that made the Booking. */
			requestId: string;
			/** Whether the Session came from an Availability rather than being published. */
			fromAvailability: boolean;
			/** The other person: the Partner when the viewer hosts, else the Owner. */
			counterpart: Pick<PublicProfile, "displayName" | "username">;
	  }
	| { kind: "open"; session: OwnedSession };

// The endpoints' largest page.
const PAGE_LIMIT = 50;

/** Every page of a cursor-paginated list, followed until `nextCursor` is null. */
async function allPages<T>(
	fetchPage: (
		cursor: string | undefined,
	) => Promise<{ items: T[]; nextCursor: string | null }>,
) {
	const items: T[] = [];
	let cursor: string | undefined;
	do {
		const page = await fetchPage(cursor);
		items.push(...page.items);
		cursor = page.nextCursor ?? undefined;
	} while (cursor);
	return items;
}

/**
 * The viewer's Upcoming list: their Bookings as Owner or Partner, and their
 * open published Sessions, soonest first. A Booking's Partner, approved
 * request and origin come from its Session's request history (as Owner) or
 * from the viewer's own requests (as Partner): the Bookings list carries
 * neither.
 */
export function useUpcoming() {
	const api = useApi();
	const me = useMyProfile();

	const booked = useQuery({
		queryKey: queryKeys.mySessionsBooked,
		queryFn: () =>
			allPages(async (cursor) =>
				unwrap(
					await api.GET("/api/me/sessions-booked", {
						params: { query: { limit: PAGE_LIMIT, ...(cursor && { cursor }) } },
					}),
				),
			),
	});

	const created = useQuery({
		queryKey: queryKeys.mySessionsCreated,
		queryFn: () =>
			allPages(async (cursor) =>
				unwrap(
					await api.GET("/api/me/sessions-created", {
						params: { query: { limit: PAGE_LIMIT, ...(cursor && { cursor }) } },
					}),
				),
			),
		// Open Sessions that haven't started; booked ones come from sessions-booked.
		select: (sessions) => {
			const now = Date.now();
			return sessions.filter(
				(session) =>
					session.status === "open" && Date.parse(session.startsAt) > now,
			);
		},
	});

	const viewerId = me.data?.userId;
	const bookings = viewerId ? (booked.data ?? []) : [];
	const hosted = bookings.filter((session) => session.ownerId === viewerId);
	const joinsAny = bookings.some((session) => session.ownerId !== viewerId);

	const hostedRequests = useQueries({
		queries: hosted.map((session) => ({
			queryKey: queryKeys.sessionRequests(session.sessionId),
			queryFn: () =>
				allPages(async (cursor) =>
					unwrap(
						await api.GET("/api/sessions/{sessionId}/requests", {
							params: {
								path: { sessionId: session.sessionId },
								query: { limit: PAGE_LIMIT, ...(cursor && { cursor }) },
							},
						}),
					),
				),
		})),
	});

	// Newest first, every page; a joined Booking's approved request is among them.
	const myRequests = useMySessionRequests();

	const queries = [
		me,
		booked,
		created,
		...hostedRequests,
		...(joinsAny ? [myRequests] : []),
	];
	const error = queries.find((query) => query.isError)?.error ?? null;
	const isPending = queries.some((query) => query.isPending);

	if (error) return { isPending: false, error, data: undefined } as const;
	if (isPending || !viewerId || !booked.data || !created.data) {
		return { isPending: true, error: null, data: undefined } as const;
	}

	const items: UpcomingItem[] = [];

	hosted.forEach((session, index) => {
		const approved = hostedRequests[index]?.data?.find(
			(request) => request.status === "approved",
		);
		if (!approved) return;
		items.push({
			kind: "booking",
			session,
			role: "owner",
			requestId: approved.requestId,
			fromAvailability: approved.availabilityId !== null,
			counterpart: approved.requester,
		});
	});

	for (const session of bookings) {
		if (session.ownerId === viewerId) continue;
		const approved = myRequests.data?.find(
			(request) =>
				request.status === "approved" &&
				request.sessionId === session.sessionId,
		);
		if (!approved) continue;
		items.push({
			kind: "booking",
			session,
			role: "partner",
			requestId: approved.requestId,
			fromAvailability: approved.availabilityId !== null,
			counterpart: session.owner,
		});
	}

	for (const session of created.data) {
		items.push({ kind: "open", session });
	}

	items.sort(
		(a, b) =>
			Date.parse(a.session.startsAt) - Date.parse(b.session.startsAt) ||
			a.session.sessionId.localeCompare(b.session.sessionId),
	);

	return { isPending: false, error: null, data: items } as const;
}

/** Everything a cancellation changes: Upcoming, both request lists, the nav badge and Openings. */
function useInvalidateSessions() {
	const queryClient = useQueryClient();
	return () =>
		Promise.all(
			[
				queryKeys.mySessionsBooked,
				queryKeys.mySessionsCreated,
				queryKeys.mySessionRequests,
				queryKeys.requestsToReview,
				queryKeys.sessions,
				// A cancelled Booking from an Availability frees its time.
				queryKeys.availabilities,
			].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
		);
}

/** Cancel Booking: the Partner cancels their approved Session Request. */
export function useCancelBooking() {
	const api = useApi();
	const invalidate = useInvalidateSessions();
	return useMutation({
		mutationFn: async ({
			sessionId,
			requestId,
		}: {
			sessionId: string;
			requestId: string;
		}) =>
			unwrap(
				await api.POST(
					"/api/sessions/{sessionId}/requests/{requestId}/cancel",
					{ params: { path: { sessionId, requestId } } },
				),
			),
		onSettled: invalidate,
	});
}

/** Cancel Session: the Owner cancels their Session and every Active Session Request on it. */
export function useCancelSession() {
	const api = useApi();
	const invalidate = useInvalidateSessions();
	return useMutation({
		mutationFn: async (sessionId: string) => {
			const { error, response } = await api.DELETE(
				"/api/sessions/{sessionId}",
				{ params: { path: { sessionId } } },
			);
			if (error) unwrap({ error, response });
		},
		onSettled: invalidate,
	});
}
