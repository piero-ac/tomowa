import { useMutation, useQuery } from "@tanstack/react-query";

import { useApi } from "../api-provider";
import { unwrap, type ApiSchemas } from "../client";
import { fetchAllPages } from "../pagination";
import { queryKeys } from "../query-keys";
import { useMyProfile } from "./me";
import { useRefreshAfterSchedulingWrite } from "./scheduling-writes";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];

/** One entry in Sessions → Upcoming. */
export type UpcomingItem =
	| {
			kind: "booking";
			/** Carries its Partner, approved request and origin. */
			session: BookedSession;
			/** The viewer hosts it (Owner) or joined it (Partner). */
			role: "owner" | "partner";
	  }
	| { kind: "open"; session: OwnedSession };

/**
 * The viewer's Upcoming list: their Bookings as Owner or Partner, and their
 * open published Sessions, soonest first. The viewer's role in a Booking
 * comes from its Owner id.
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

	const error = [me, booked, created].find((query) => query.isError)?.error;

	if (error) return { isPending: false, error, data: undefined } as const;
	if (!me.data || !booked.data || !created.data) {
		return { isPending: true, error: null, data: undefined } as const;
	}

	const viewerId = me.data.userId;
	const items: UpcomingItem[] = [
		...booked.data.map((session): UpcomingItem => ({
			kind: "booking",
			session,
			role: session.ownerId === viewerId ? "owner" : "partner",
		})),
		...created.data.map((session): UpcomingItem => ({ kind: "open", session })),
	];

	items.sort(
		(a, b) =>
			Date.parse(a.session.startsAt) - Date.parse(b.session.startsAt) ||
			a.session.sessionId.localeCompare(b.session.sessionId),
	);

	return { isPending: false, error: null, data: items } as const;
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

/**
 * The Owner adds, changes or removes (`null`) a Booking's Meeting Link. Only
 * while the Session is booked and hasn't started (ADR-0009).
 */
export function useSetMeetingLink() {
	const api = useApi();
	const refresh = useRefreshAfterSchedulingWrite();
	return useMutation({
		mutationFn: async ({
			sessionId,
			meetingLink,
		}: {
			sessionId: string;
			meetingLink: string | null;
		}) =>
			unwrap(
				await api.PATCH("/api/sessions/{sessionId}", {
					params: { path: { sessionId } },
					body: { meetingLink },
				}),
			),
		onSettled: refresh,
	});
}
