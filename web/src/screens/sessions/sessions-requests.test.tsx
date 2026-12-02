import { screen, waitFor, within } from "@testing-library/react";

import type { ApiSchemas } from "@/api/client";
import { profiles } from "@/test/fixtures/personas";
import {
	joinRequestToReview,
	proposalToReview,
	publicProfile,
	sentJoinRequest,
	sentProposal,
} from "@/test/fixtures/session-requests";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type RequestToReview = ApiSchemas["RequestToReview"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/**
 * The API with these requests to review. Approve and Decline (either kind)
 * take a request off the list, as the real API does.
 */
function reviewing(initial: RequestToReview[]) {
	let items = [...initial];
	const decide = (requestId: string, status: "approved" | "declined") => {
		const request = initial.find((item) => item.requestId === requestId);
		items = items.filter((item) => item.requestId !== requestId);
		return sessionRequestFor(request ?? initial[0], status);
	};

	server.use(
		http.get("/api/me/requests-to-review", ({ response }) =>
			response(200).json({ items, total: items.length }),
		),
		http.post(
			"/api/sessions/{sessionId}/requests/{requestId}/approve",
			({ params, response }) =>
				response(200).json(decide(params.requestId, "approved")),
		),
		http.post(
			"/api/sessions/{sessionId}/requests/{requestId}/decline",
			({ params, response }) =>
				response(200).json(decide(params.requestId, "declined")),
		),
		http.post(
			"/api/availabilities/{availabilityId}/requests/{requestId}/approve",
			({ params, response }) =>
				response(200).json(decide(params.requestId, "approved")),
		),
		http.post(
			"/api/availabilities/{availabilityId}/requests/{requestId}/decline",
			({ params, response }) =>
				response(200).json(decide(params.requestId, "declined")),
		),
	);
}

function sessionRequestFor(
	request: RequestToReview,
	status: "approved" | "declined",
): ApiSchemas["SessionRequest"] {
	const isProposal = request.kind === "proposal";
	return {
		requestId: request.requestId,
		sessionId: request.sessionId,
		availabilityId: request.availabilityId,
		proposedStartsAt: isProposal ? request.startsAt : null,
		proposedDurationMinutes: isProposal ? request.durationMinutes : null,
		requesterId: request.requester.userId,
		status,
		message: request.message,
		createdAt: request.createdAt,
		respondedAt: request.createdAt,
		updatedAt: request.createdAt,
	};
}

/** The API with these Session Requests sent by the viewer; Cancel Request removes one. */
function sending(initial: UserSessionRequest[]) {
	let items = [...initial];
	const cancel = (requestId: string) => {
		const request =
			initial.find((item) => item.requestId === requestId) ?? initial[0];
		items = items.filter((item) => item.requestId !== requestId);
		const cancelled: ApiSchemas["SessionRequest"] = {
			...request,
			status: "cancelled",
		};
		return cancelled;
	};

	server.use(
		http.get("/api/me/session-requests", ({ response }) =>
			response(200).json({ items, nextCursor: null }),
		),
		http.get("/api/availabilities/{availabilityId}", ({ params, response }) =>
			response(200).json({
				availabilityId: params.availabilityId,
				ownerId: profiles.owner.userId,
				owner: publicProfile(profiles.owner),
				timezone: "Asia/Tokyo",
				targetLanguage: "日本語",
				helpLanguage: "Español",
				description: "Weekday mornings.",
				allowedDurations: [30, 60],
				minimumNoticeHours: 12,
				windows: [{ weekday: 1, startTime: "07:00", endTime: "09:00" }],
				createdAt: "2026-01-01T00:00:00.000Z",
				updatedAt: "2026-01-01T00:00:00.000Z",
			}),
		),
		http.post(
			"/api/sessions/{sessionId}/requests/{requestId}/cancel",
			({ params, response }) => response(200).json(cancel(params.requestId)),
		),
		http.post(
			"/api/availabilities/{availabilityId}/requests/{requestId}/cancel",
			({ params, response }) => response(200).json(cancel(params.requestId)),
		),
	);
}

/** The POSTs the app sent to a path. */
function postsTo(requests: Request[], path: string) {
	return requests.filter(
		(request) => request.method === "POST" && request.url.endsWith(path),
	);
}

async function approveThrough(
	user: ReturnType<typeof renderApp>["user"],
	name: string,
) {
	await user.click(
		await screen.findByRole("button", { name: `Approve ${name}'s request` }),
	);
	const dialog = await screen.findByRole("alertdialog");
	await user.click(within(dialog).getByRole("button", { name: "Approve" }));
}

describe("Sessions, Requests: to review", () => {
	it("lists both kinds of request, soonest first, in the viewer's time zone", async () => {
		reviewing([proposalToReview(), joinRequestToReview()]);
		renderApp({ route: "/sessions", as: "owner" });

		const list = await screen.findByRole("list", { name: "To review" });
		const [proposal, join] = await within(list).findAllByRole("listitem");

		// The owner Persona is in Asia/Tokyo.
		expect(within(proposal).getByText("Lucía Flores")).toBeInTheDocument();
		expect(within(proposal).getByText("proposed a time")).toBeInTheDocument();
		expect(
			within(proposal).getByText(/Fri, Jan 11 · 7:00\sAM – 7:30\sAM/),
		).toBeInTheDocument();
		expect(
			within(proposal).getByText("日本語 · help in Español"),
		).toBeInTheDocument();
		expect(within(proposal).getByText("30 min")).toBeInTheDocument();
		expect(
			within(proposal).getByText("Could we practise one evening?"),
		).toBeInTheDocument();

		expect(within(join).getByText("Haruto Mori")).toBeInTheDocument();
		expect(
			within(join).getByText("asked to join Ordering food"),
		).toBeInTheDocument();
		expect(
			within(join).getByText(/Fri, Jan 11 · 9:15\sAM – 10:00\sAM/),
		).toBeInTheDocument();
		expect(within(join).getByText("45 min")).toBeInTheDocument();
	});

	it("approves a proposal after warning what else will be Declined", async () => {
		const proposal = proposalToReview();
		reviewing([proposal, joinRequestToReview()]);
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		await user.click(
			await screen.findByRole("button", {
				name: "Approve Lucía Flores's request",
			}),
		);
		const dialog = await screen.findByRole("alertdialog");
		expect(dialog).toHaveTextContent(
			"Every other pending request on this Session, and every proposal that overlaps it, will be Declined.",
		);
		await user.click(within(dialog).getByRole("button", { name: "Approve" }));

		await waitFor(() =>
			expect(screen.queryByText("Lucía Flores")).not.toBeInTheDocument(),
		);
		expect(
			postsTo(
				requests,
				`/api/availabilities/${proposal.availabilityId}/requests/${proposal.requestId}/approve`,
			),
		).toHaveLength(1);
		expect(screen.getByText("Haruto Mori")).toBeInTheDocument();
	});

	it("approves a request to join a published Session", async () => {
		const join = joinRequestToReview();
		reviewing([join]);
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		await approveThrough(user, "Haruto Mori");

		await waitFor(() =>
			expect(screen.queryByText("Haruto Mori")).not.toBeInTheDocument(),
		);
		expect(
			postsTo(
				requests,
				`/api/sessions/${join.sessionId}/requests/${join.requestId}/approve`,
			),
		).toHaveLength(1);
	});

	it("sends nothing when the approval warning is dismissed", async () => {
		reviewing([proposalToReview()]);
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		await user.click(
			await screen.findByRole("button", {
				name: "Approve Lucía Flores's request",
			}),
		);
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Keep reviewing",
			}),
		);

		await waitFor(() =>
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
		);
		expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
		expect(screen.getByText("Lucía Flores")).toBeInTheDocument();
	});

	it("declines either kind of request", async () => {
		const proposal = proposalToReview();
		const join = joinRequestToReview();
		reviewing([proposal, join]);
		const { user, requests } = renderApp({ route: "/sessions", as: "owner" });

		await user.click(
			await screen.findByRole("button", {
				name: "Decline Haruto Mori's request",
			}),
		);
		await waitFor(() =>
			expect(screen.queryByText("Haruto Mori")).not.toBeInTheDocument(),
		);
		await user.click(
			screen.getByRole("button", { name: "Decline Lucía Flores's request" }),
		);
		await waitFor(() =>
			expect(screen.queryByText("Lucía Flores")).not.toBeInTheDocument(),
		);

		expect(
			postsTo(
				requests,
				`/api/sessions/${join.sessionId}/requests/${join.requestId}/decline`,
			),
		).toHaveLength(1);
		expect(
			postsTo(
				requests,
				`/api/availabilities/${proposal.availabilityId}/requests/${proposal.requestId}/decline`,
			),
		).toHaveLength(1);
	});

	it("explains a conflict in plain language", async () => {
		reviewing([proposalToReview()]);
		server.use(
			http.post(
				"/api/availabilities/{availabilityId}/requests/{requestId}/approve",
				({ response }) =>
					response(409).json({
						message: "You already have an active session during this time.",
					}),
			),
		);
		const { user } = renderApp({ route: "/sessions", as: "owner" });

		await approveThrough(user, "Lucía Flores");

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Couldn't approve the request");
		expect(alert).toHaveTextContent(
			"You already have an active session during this time.",
		);
		expect(screen.getByText("Lucía Flores")).toBeInTheDocument();
	});
});

describe("Sessions, Requests: sent by you", () => {
	it("lists the viewer's pending requests, soonest first, and cancels them", async () => {
		const join = sentJoinRequest();
		const proposal = sentProposal();
		sending([
			join,
			proposal,
			sentJoinRequest({
				requestId: "30000000-0000-4000-8000-000000000009",
				status: "declined",
			}),
		]);
		const { user, requests } = renderApp({
			route: "/sessions",
			as: "requester",
		});

		const list = await screen.findByRole("list", { name: "Sent by you" });
		const items = await within(list).findAllByRole("listitem");
		expect(items).toHaveLength(2);
		const [proposalCard, joinCard] = items;

		// The requester Persona is in America/Lima.
		expect(
			await within(proposalCard).findByText("Akari Tanaka"),
		).toBeInTheDocument();
		expect(
			within(proposalCard).getByText("you proposed a time"),
		).toBeInTheDocument();
		expect(
			within(proposalCard).getByText(/Thu, Jan 10 · 5:00\sPM – 5:30\sPM/),
		).toBeInTheDocument();
		expect(
			within(proposalCard).getByText("日本語 · help in Español"),
		).toBeInTheDocument();
		expect(within(joinCard).getByText("Akari Tanaka")).toBeInTheDocument();
		expect(
			within(joinCard).getByText("you asked to join Daily routines"),
		).toBeInTheDocument();

		await user.click(
			within(joinCard).getByRole("button", { name: "Cancel Request" }),
		);
		await waitFor(() =>
			expect(
				screen.queryByText("you asked to join Daily routines"),
			).not.toBeInTheDocument(),
		);
		expect(
			postsTo(
				requests,
				`/api/sessions/${join.sessionId}/requests/${join.requestId}/cancel`,
			),
		).toHaveLength(1);

		await user.click(screen.getByRole("button", { name: "Cancel Request" }));
		await waitFor(() =>
			expect(screen.queryByText("you proposed a time")).not.toBeInTheDocument(),
		);
		expect(
			postsTo(
				requests,
				`/api/availabilities/${proposal.availabilityId}/requests/${proposal.requestId}/cancel`,
			),
		).toHaveLength(1);
	});
});

describe("Sessions, Requests: empty states and nav badge", () => {
	it("shows an empty state when there is nothing to review or sent", async () => {
		renderApp({ route: "/sessions", as: "owner" });

		expect(
			await screen.findByRole("heading", { name: "No requests yet" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Set your availability" }),
		).toBeInTheDocument();
	});

	it("says when one list is empty and the other isn't", async () => {
		sending([sentJoinRequest()]);
		renderApp({ route: "/sessions", as: "requester" });

		expect(
			await screen.findByRole("list", { name: "Sent by you" }),
		).toBeInTheDocument();
		expect(screen.getByText(/Nothing to review/)).toBeInTheDocument();
	});

	it("shows the to-review count on the nav and updates it after each decision", async () => {
		reviewing([proposalToReview(), joinRequestToReview()]);
		const { user } = renderApp({ route: "/find", as: "owner" });
		const nav = await screen.findByRole("navigation", { name: "Main" });

		const sessionsLink = await within(nav).findByRole("link", {
			name: "Sessions, 2 to review",
		});
		await user.click(sessionsLink);

		await user.click(
			await screen.findByRole("button", {
				name: "Decline Haruto Mori's request",
			}),
		);
		expect(
			await within(nav).findByRole("link", { name: "Sessions, 1 to review" }),
		).toBeInTheDocument();

		await approveThrough(user, "Lucía Flores");
		expect(
			await within(nav).findByRole("link", { name: "Sessions" }),
		).toBeInTheDocument();
	});
});
