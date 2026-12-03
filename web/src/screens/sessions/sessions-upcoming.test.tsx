import { screen, within } from "@testing-library/react";

import type { ApiSchemas } from "@/api/client";
import {
	approvedRequestOn,
	availabilityBooking,
	hostedBooking,
	joinedBooking,
	myApprovedRequestFor,
	myOpenSession,
} from "@/test/fixtures/bookings";
import { profiles } from "@/test/fixtures/personas";
import { publicProfile } from "@/test/fixtures/session-requests";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];
type SessionRequestWithRequester = ApiSchemas["SessionRequestWithRequester"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/**
 * The API with these Bookings, Sessions created and Session Requests.
 * Cancel Booking and Cancel Session take the Session off Upcoming, as the
 * real API does (a Reopened Session lands back in Sessions created as open).
 */
function upcoming({
	booked = [],
	created = [],
	requestsOn = {},
	myRequests = [],
}: {
	booked?: BookedSession[];
	created?: OwnedSession[];
	requestsOn?: Record<string, SessionRequestWithRequester[]>;
	myRequests?: UserSessionRequest[];
}) {
	let bookedNow = [...booked];
	let createdNow = [...created];
	const drop = (sessionId: string) => {
		bookedNow = bookedNow.filter((session) => session.sessionId !== sessionId);
		createdNow = createdNow.filter(
			(session) => session.sessionId !== sessionId,
		);
	};

	server.use(
		http.get("/api/me/sessions-booked", ({ response }) =>
			response(200).json({ items: bookedNow, nextCursor: null }),
		),
		http.get("/api/me/sessions-created", ({ response }) =>
			response(200).json({ items: createdNow, nextCursor: null }),
		),
		http.get("/api/sessions/{sessionId}/requests", ({ params, response }) =>
			response(200).json({
				items: requestsOn[params.sessionId] ?? [],
				nextCursor: null,
			}),
		),
		http.get("/api/me/session-requests", ({ response }) =>
			response(200).json({ items: myRequests, nextCursor: null }),
		),
		http.post(
			"/api/sessions/{sessionId}/requests/{requestId}/cancel",
			({ params, response }) => {
				drop(params.sessionId);
				const request = myRequests.find(
					(item) => item.requestId === params.requestId,
				);
				if (!request) return response(404).json({ message: "Not found." });
				return response(200).json({
					requestId: request.requestId,
					sessionId: request.sessionId,
					availabilityId: request.availabilityId,
					proposedStartsAt: request.proposedStartsAt,
					proposedDurationMinutes: request.proposedDurationMinutes,
					requesterId: request.requesterId,
					status: "cancelled",
					message: request.message,
					createdAt: request.createdAt,
					respondedAt: request.respondedAt,
					updatedAt: request.updatedAt,
				});
			},
		),
		http.delete("/api/sessions/{sessionId}", ({ params, response }) => {
			drop(params.sessionId);
			return response(204).empty();
		}),
	);
}

async function openUpcoming(user: ReturnType<typeof renderApp>["user"]) {
	await user.click(await screen.findByRole("tab", { name: "Upcoming" }));
	return screen.findByRole("list", { name: "Upcoming" });
}

describe("Sessions, Upcoming: listing", () => {
	it("lists the Owner's Bookings and open Sessions, soonest first, in their time zone", async () => {
		const fromAvailability = availabilityBooking();
		const published = hostedBooking();
		const open = myOpenSession();
		upcoming({
			booked: [fromAvailability, published],
			created: [open],
			requestsOn: {
				[fromAvailability.sessionId]: [
					approvedRequestOn(fromAvailability, {
						availabilityId: "50000000-0000-4000-8000-000000000001",
						requester: publicProfile(profiles.requester),
						requesterId: profiles.requester.userId,
					}),
				],
				[published.sessionId]: [approvedRequestOn(published)],
			},
		});
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		const list = await openUpcoming(user);
		const [first, second, third] = within(list).getAllByRole("listitem");

		// The owner Persona is in Asia/Tokyo.
		expect(
			within(first).getByText("日本語 practice with Lucía Flores"),
		).toBeInTheDocument();
		expect(within(first).getByText("you host")).toBeInTheDocument();
		expect(
			within(first).getByText("Thu, Jan 10 · 9:00 pm – 9:30 pm"),
		).toBeInTheDocument();
		expect(
			within(first).getByText("From your availability"),
		).toBeInTheDocument();
		expect(
			within(first).getByRole("link", { name: "Meeting link" }),
		).toHaveAttribute("href", "https://meet.example.com/akari");

		expect(
			within(second).getByText("Daily routines with Haruto Mori"),
		).toBeInTheDocument();
		expect(within(second).getByText("you host")).toBeInTheDocument();
		expect(
			within(second).getByText("Sun, Jan 13 · 6:30 am – 7:00 am"),
		).toBeInTheDocument();
		expect(within(second).queryByText(/availability/)).not.toBeInTheDocument();
		expect(
			within(second).getByRole("link", { name: "Meeting link" }),
		).toHaveAttribute("href", "https://meet.example.com/daily-routines");

		expect(within(third).getByText("Travel stories")).toBeInTheDocument();
		expect(within(third).getByText("Open · 2 requests")).toBeInTheDocument();
		expect(
			within(third).getByText("Sun, Jan 13 · 7:00 pm – 8:00 pm"),
		).toBeInTheDocument();
	});

	it("lists the Partner's Bookings with their Owner and where they came from", async () => {
		const joined = joinedBooking();
		const fromAvailability = availabilityBooking();
		upcoming({
			booked: [fromAvailability, joined],
			myRequests: [
				myApprovedRequestFor(joined),
				myApprovedRequestFor(fromAvailability, {
					availabilityId: "50000000-0000-4000-8000-000000000001",
				}),
			],
		});
		const { user } = renderApp({ route: "/sessions", as: "requester" });

		const list = await openUpcoming(user);
		const [first, second] = within(list).getAllByRole("listitem");

		// The requester Persona is in America/Lima.
		expect(
			within(first).getByText("日本語 practice with Akari Tanaka"),
		).toBeInTheDocument();
		expect(
			within(first).getByText("Thu, Jan 10 · 7:00 am – 7:30 am"),
		).toBeInTheDocument();
		expect(
			within(first).getByText("From Akari's availability"),
		).toBeInTheDocument();
		expect(within(first).queryByText("you host")).not.toBeInTheDocument();

		expect(
			within(second).getByText("Ordering food with Akari Tanaka"),
		).toBeInTheDocument();
		expect(
			within(second).getByText("Fri, Jan 11 · 9:30 am – 10:15 am"),
		).toBeInTheDocument();
		expect(within(second).queryByText(/availability/)).not.toBeInTheDocument();
		expect(
			within(second).getByRole("link", { name: "Meeting link" }),
		).toHaveAttribute("href", "https://meet.example.com/ordering-food");
	});

	it("leaves out Sessions created that are booked, cancelled or past", async () => {
		const published = hostedBooking();
		upcoming({
			booked: [published],
			created: [
				myOpenSession({ ...published, status: "booked" }),
				myOpenSession({
					sessionId: "20000000-0000-4000-8000-000000000021",
					status: "cancelled",
				}),
				myOpenSession({
					sessionId: "20000000-0000-4000-8000-000000000022",
					startsAt: "2020-01-01T00:00:00.000Z",
				}),
			],
			requestsOn: { [published.sessionId]: [approvedRequestOn(published)] },
		});
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		const list = await openUpcoming(user);
		expect(within(list).getAllByRole("listitem")).toHaveLength(1);
	});

	it("still shows a hosted Booking whose approved request can't be found", async () => {
		const hosted = hostedBooking();
		upcoming({ booked: [hosted], requestsOn: { [hosted.sessionId]: [] } });
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		const card = within(within(await openUpcoming(user)).getByRole("listitem"));
		expect(card.getByText(hosted.title)).toBeInTheDocument();
		expect(card.getByText("you host")).toBeInTheDocument();
		expect(card.getByText("Booked")).toBeInTheDocument();
		expect(
			card.getByRole("link", { name: "Meeting link" }),
		).toBeInTheDocument();
		expect(
			card.getByRole("button", { name: "Cancel Session" }),
		).toBeInTheDocument();
	});

	it("still shows a joined Booking whose approved request can't be found, without Cancel Booking", async () => {
		const joined = joinedBooking();
		upcoming({ booked: [joined], myRequests: [] });
		const { user } = renderApp({ route: "/sessions", as: "requester" });

		const card = within(within(await openUpcoming(user)).getByRole("listitem"));
		expect(
			card.getByText("Ordering food with Akari Tanaka"),
		).toBeInTheDocument();
		expect(
			card.getByRole("link", { name: "Meeting link" }),
		).toBeInTheDocument();
		expect(
			card.queryByRole("button", { name: "Cancel Booking" }),
		).not.toBeInTheDocument();
	});
});

/** The POSTs or DELETEs the app sent to a path. */
function writesTo(requests: Request[], method: string, path: string) {
	return requests.filter(
		(request) => request.method === method && request.url.endsWith(path),
	);
}

describe("Sessions, Upcoming: role-dependent actions", () => {
	it("offers the Partner only Cancel Booking and the Owner only Cancel Session", async () => {
		const joined = joinedBooking();
		upcoming({ booked: [joined], myRequests: [myApprovedRequestFor(joined)] });
		const partner = renderApp({ route: "/sessions", as: "requester" });

		const partnerCard = within(await openUpcoming(partner.user)).getByRole(
			"listitem",
		);
		expect(
			within(partnerCard).getByRole("button", { name: "Cancel Booking" }),
		).toBeInTheDocument();
		expect(
			within(partnerCard).queryByRole("button", { name: "Cancel Session" }),
		).not.toBeInTheDocument();
		partner.unmount();

		const hosted = hostedBooking();
		upcoming({
			booked: [hosted],
			created: [myOpenSession()],
			requestsOn: { [hosted.sessionId]: [approvedRequestOn(hosted)] },
		});
		const owner = renderApp({ route: "/sessions", as: "owner" });

		const ownerCards = within(await openUpcoming(owner.user)).getAllByRole(
			"listitem",
		);
		expect(ownerCards).toHaveLength(2);
		for (const card of ownerCards) {
			expect(
				within(card).getByRole("button", { name: "Cancel Session" }),
			).toBeInTheDocument();
			expect(
				within(card).queryByRole("button", { name: "Cancel Booking" }),
			).not.toBeInTheDocument();
		}
	});
});

describe("Sessions, Upcoming: Cancel Booking", () => {
	it("explains that a published Session is Reopened, then cancels and refreshes", async () => {
		const joined = joinedBooking();
		const approved = myApprovedRequestFor(joined);
		upcoming({ booked: [joined], myRequests: [approved] });
		const { user, requests } = renderApp({
			route: "/sessions",
			as: "requester",
		});

		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Cancel Booking" }),
		);

		const dialog = await screen.findByRole("alertdialog", {
			name: "Cancel this booking?",
		});
		expect(dialog).toHaveTextContent(
			"You'll leave “Ordering food” with Akari Tanaka on Fri, Jan 11 at 9:30 am. The session opens again so other people can request it.",
		);
		// The API doesn't store a reason.
		expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
		expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();

		await user.click(
			within(dialog).getByRole("button", { name: "Cancel Booking" }),
		);

		expect(
			await screen.findByText("The session is open for requests again."),
		).toBeInTheDocument();
		expect(
			await screen.findByRole("heading", { name: "Nothing booked yet" }),
		).toBeInTheDocument();
		expect(
			writesTo(
				requests,
				"POST",
				`/api/sessions/${joined.sessionId}/requests/${approved.requestId}/cancel`,
			),
		).toHaveLength(1);
	});

	it("explains that a Session from an Availability is cancelled and its time freed", async () => {
		const fromAvailability = availabilityBooking();
		const approved = myApprovedRequestFor(fromAvailability, {
			availabilityId: "50000000-0000-4000-8000-000000000001",
		});
		upcoming({ booked: [fromAvailability], myRequests: [approved] });
		const { user, requests } = renderApp({
			route: "/sessions",
			as: "requester",
		});

		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Cancel Booking" }),
		);

		const dialog = await screen.findByRole("alertdialog", {
			name: "Cancel this booking?",
		});
		expect(dialog).toHaveTextContent(
			"Your session with Akari Tanaka on Thu, Jan 10 at 7:00 am will be cancelled. That time becomes free again in Akari's availability, so anyone can propose it.",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Cancel Booking" }),
		);

		expect(
			await screen.findByText(
				"That time is free again in Akari's availability.",
			),
		).toBeInTheDocument();
		expect(
			writesTo(
				requests,
				"POST",
				`/api/sessions/${fromAvailability.sessionId}/requests/${approved.requestId}/cancel`,
			),
		).toHaveLength(1);
	});

	it("sends nothing when the Partner keeps the Booking", async () => {
		const joined = joinedBooking();
		upcoming({ booked: [joined], myRequests: [myApprovedRequestFor(joined)] });
		const { user, requests } = renderApp({
			route: "/sessions",
			as: "requester",
		});

		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Cancel Booking" }),
		);
		await user.click(
			await screen.findByRole("button", { name: "Keep booking" }),
		);

		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(
			requests.filter((request) => request.method === "POST"),
		).toHaveLength(0);
	});
});

describe("Sessions, Upcoming: Cancel Session", () => {
	it("warns that the Booking goes with it, then cancels and refreshes", async () => {
		const hosted = hostedBooking();
		upcoming({
			booked: [hosted],
			requestsOn: { [hosted.sessionId]: [approvedRequestOn(hosted)] },
		});
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Cancel Session" }),
		);

		const dialog = await screen.findByRole("alertdialog", {
			name: "Cancel this session?",
		});
		expect(dialog).toHaveTextContent(
			"“Daily routines” on Sun, Jan 13 at 6:30 am will be cancelled, and so will every active request on it, including Haruto Mori's booking. This can't be undone.",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Cancel Session" }),
		);

		expect(await screen.findByText("Session cancelled")).toBeInTheDocument();
		expect(
			await screen.findByRole("heading", { name: "Nothing booked yet" }),
		).toBeInTheDocument();
		expect(
			writesTo(requests, "DELETE", `/api/sessions/${hosted.sessionId}`),
		).toHaveLength(1);
	});

	it("cancels an open Session and its pending requests, refreshing the nav badge", async () => {
		const open = myOpenSession();
		upcoming({ created: [open] });
		let toReview = 2;
		server.use(
			http.get("/api/me/requests-to-review", ({ response }) =>
				response(200).json({ items: [], total: toReview }),
			),
			http.delete("/api/sessions/{sessionId}", ({ response }) => {
				toReview = 0;
				return response(204).empty();
			}),
		);
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		expect(
			await screen.findByRole("link", { name: "Sessions, 2 to review" }),
		).toBeInTheDocument();
		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Cancel Session" }),
		);

		const dialog = await screen.findByRole("alertdialog");
		expect(dialog).toHaveTextContent(
			"“Travel stories” on Sun, Jan 13 at 7:00 pm will be cancelled, and so will every active request on it. This can't be undone.",
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Cancel Session" }),
		);

		expect(
			await screen.findByRole("link", { name: "Sessions" }),
		).toBeInTheDocument();
	});
});

describe("Sessions, Upcoming: empty state", () => {
	it("points to Find when nothing is booked or open", async () => {
		const { user, currentPath } = renderApp({
			route: "/sessions",
			as: "requester",
		});
		await user.click(await screen.findByRole("tab", { name: "Upcoming" }));

		expect(
			await screen.findByRole("heading", { name: "Nothing booked yet" }),
		).toBeInTheDocument();
		await user.click(
			screen.getByRole("link", { name: "Find a practice partner" }),
		);
		expect(currentPath()).toBe("/find");
	});
});
