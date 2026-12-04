import { screen, within } from "@testing-library/react";

import type { ApiSchemas } from "@/api/client";
import {
	availabilityBooking,
	hostedBooking,
	joinedBooking,
	myOpenSession,
} from "@/test/fixtures/bookings";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type BookedSession = ApiSchemas["BookedSession"];
type OwnedSession = ApiSchemas["OwnedSession"];

/**
 * The API with these Bookings and Sessions created. Cancel Booking and Cancel Session take the Session off Upcoming, as the
 * real API does (a Reopened Session lands back in Sessions created as open).
 */
function upcoming({
	booked = [],
	created = [],
}: {
	booked?: BookedSession[];
	created?: OwnedSession[];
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
		http.post(
			"/api/sessions/{sessionId}/requests/{requestId}/cancel",
			({ params, response }) => {
				const booking = bookedNow.find(
					(session) => session.approvedRequestId === params.requestId,
				);
				if (!booking) return response(404).json({ message: "Not found." });
				drop(params.sessionId);
				return response(200).json({
					requestId: booking.approvedRequestId,
					sessionId: booking.sessionId,
					availabilityId: null,
					proposedStartsAt: null,
					proposedDurationMinutes: null,
					requesterId: booking.partner.userId,
					status: "cancelled",
					message: null,
					createdAt: booking.createdAt,
					respondedAt: booking.updatedAt,
					updatedAt: booking.updatedAt,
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
		// An open Session has no Meeting Link yet (ADR-0009).
		expect(within(third).queryByText(/meeting link/i)).not.toBeInTheDocument();
	});

	it("lists the Partner's Bookings with their Owner and where they came from", async () => {
		const joined = joinedBooking();
		const fromAvailability = availabilityBooking();
		upcoming({ booked: [fromAvailability, joined] });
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
		});
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		const list = await openUpcoming(user);
		expect(within(list).getAllByRole("listitem")).toHaveLength(1);
	});
});

/** The POSTs or DELETEs the app sent to a path. */
function writesTo(requests: Request[], method: string, path: string) {
	return requests.filter(
		(request) => request.method === method && request.url.endsWith(path),
	);
}

describe("Sessions, Upcoming: Cancel Booking", () => {
	it("explains that a published Session is Reopened, then cancels and refreshes", async () => {
		const joined = joinedBooking();
		upcoming({ booked: [joined] });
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
				`/api/sessions/${joined.sessionId}/requests/${joined.approvedRequestId}/cancel`,
			),
		).toHaveLength(1);
	});

	it("explains that a Session from an Availability is cancelled and its time freed", async () => {
		const fromAvailability = availabilityBooking();
		upcoming({ booked: [fromAvailability] });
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
				`/api/sessions/${fromAvailability.sessionId}/requests/${fromAvailability.approvedRequestId}/cancel`,
			),
		).toHaveLength(1);
	});

	it("sends nothing when the Partner keeps the Booking", async () => {
		const joined = joinedBooking();
		upcoming({ booked: [joined] });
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
		upcoming({ booked: [hosted] });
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

describe("Sessions, Upcoming: Meeting Link", () => {
	it("shows the Owner why a reused link is refused and keeps the old one", async () => {
		const published = hostedBooking();
		upcoming({ booked: [published] });
		server.use(
			http.patch("/api/sessions/{sessionId}", ({ response }) =>
				response(409).json({
					message: "This meeting link was already used for another session.",
				}),
			),
		);
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		const card = within(await openUpcoming(user)).getByRole("listitem");
		await user.click(
			within(card).getByRole("button", { name: "Change meeting link" }),
		);
		const dialog = await screen.findByRole("dialog");
		const input = within(dialog).getByLabelText("Meeting link");
		await user.clear(input);
		await user.type(input, "https://meet.example.com/used-before");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));

		expect(
			await within(dialog).findByText(
				"This meeting link was already used for another session.",
			),
		).toBeInTheDocument();
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(
			writesTo(requests, "PATCH", `/api/sessions/${published.sessionId}`),
		).toHaveLength(1);

		await user.keyboard("{Escape}");

		expect(
			within(card).getByRole("link", { name: "Meeting link" }),
		).toHaveAttribute("href", "https://meet.example.com/daily-routines");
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
