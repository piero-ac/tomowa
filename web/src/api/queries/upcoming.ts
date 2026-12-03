import { useMutation, useQueries, useQuery } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { fetchAllPages } from "../pagination";
import { queryKeys } from "../query-keys";
import { useMyProfile } from "./me";
import { useRefreshAfterSchedulingWrite } from "./scheduling-writes";
import { useMySessionRequests } from "./session-requests";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];
type PublicProfile = ApiSchemas["PublicProfile"];

type Person = Pick<PublicProfile, "displayName" | "username">;

interface ApprovedRequest {
	requestId: string;
	/** Whether the Session came from an Availability rather than being published. */
	fromAvailability: boolean;
}

/** One entry in Sessions → Upcoming. */
export type UpcomingItem =
	| {
			kind: "booking";
			session: BookedSession;
			/** The viewer hosts it (Owner) or joined it (Partner). */
			role: "owner" | "partner";
			/**
			 * The approved Session Request that made the Booking, or null when it
			 * can't be found: the Booking is still shown, without what needs it.
			 */
			approved: ApprovedRequest | null;
			/**
			 * The other person: the Owner when the viewer joined, else the Partner
			 * (null without the approved request).
			 */
			counterpart: Person | null;
	  }
	| { kind: "open"; session: OwnedSession };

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
			fetchAllPages(async (query) =>
				unwrap(await api.GET("/api/me/sessions-booked", { params: { query } })),
			),
	});

	const created = useQuery({
		queryKey: queryKeys.mySessionsCreated,
		queryFn: () =>
			fetchAllPages(async (query) =>
				unwrap(
					await api.GET("/api/me/sessions-created", { params: { query } }),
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
				fetchAllPages(async (query) =>
					unwrap(
						await api.GET("/api/sessions/{sessionId}/requests", {
							params: { path: { sessionId: session.sessionId }, query },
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
		items.push({
			kind: "booking",
			session,
			role: "owner",
			approved: approved ? approvedRequest(approved) : null,
			counterpart: approved?.requester ?? null,
		});
	});

	for (const session of bookings) {
		if (session.ownerId === viewerId) continue;
		const approved = myRequests.data?.find(
			(request) =>
				request.status === "approved" &&
				request.sessionId === session.sessionId,
		);
		items.push({
			kind: "booking",
			session,
			role: "partner",
			approved: approved ? approvedRequest(approved) : null,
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

function approvedRequest(request: {
	requestId: string;
	availabilityId: string | null;
}): ApprovedRequest {
	return {
		requestId: request.requestId,
		fromAvailability: request.availabilityId !== null,
	};
}

/** Cancel Booking: the Partner cancels their approved Session Request. */
export function useCancelBooking() {
	const api = useApi();
	const refresh = useRefreshAfterSchedulingWrite();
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
		onSettled: refresh,
	});
}

/** Cancel Session: the Owner cancels their Session and every Active Session Request on it. */
export function useCancelSession() {
	const api = useApi();
	const refresh = useRefreshAfterSchedulingWrite();
	return useMutation({
		mutationFn: async (sessionId: string) => {
			const { error, response } = await api.DELETE(
				"/api/sessions/{sessionId}",
				{ params: { path: { sessionId } } },
			);
			if (error) unwrap({ error, response });
		},
		onSettled: refresh,
	});
}
