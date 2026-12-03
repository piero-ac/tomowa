import { screen, within } from "@testing-library/react";

import { profiles } from "@/test/fixtures/personas";
import { mySessionRequest, openSession } from "@/test/fixtures/sessions";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type Persona = "owner" | "requester" | "other";

async function openTheTab(as: Persona = "requester") {
	const app = renderApp({ route: "/find", as });
	await app.user.click(
		await screen.findByRole("tab", { name: "Open sessions" }),
	);
	return app;
}

describe("Find, Open sessions", () => {
	it("lists upcoming published Sessions with their details, in the viewer's time zone", async () => {
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({
					items: [
						openSession({
							title: "Talk about food",
							// 6:00 am in Lima (UTC−5), the requester's zone.
							startsAt: "2026-12-10T11:00:00.000Z",
							durationMinutes: 45,
							targetLanguage: "日本語",
							helpLanguage: "Español",
							owner: { ...openSession().owner, displayName: "Kenji Ito" },
						}),
					],
					nextCursor: null,
				}),
			),
		);

		await openTheTab("requester");

		const card = within(
			await screen.findByRole("article", { name: "Talk about food" }),
		);
		expect(
			card.getByRole("heading", { name: "Talk about food" }),
		).toBeInTheDocument();
		expect(card.getByText("Thu, Dec 10 · 6:00 am")).toBeInTheDocument();
		expect(card.getByText("45 min")).toBeInTheDocument();
		expect(card.getByText("日本語 · help in Español")).toBeInTheDocument();
		expect(card.getByText("Kenji Ito")).toBeInTheDocument();
	});

	it("loads the next page with Load more", async () => {
		server.use(
			http.get("/api/sessions", ({ request, response }) => {
				const cursor = new URL(request.url).searchParams.get("cursor");
				return cursor === "page-2"
					? response(200).json({
							items: [openSession({ title: "Second page" })],
							nextCursor: null,
						})
					: response(200).json({
							items: [openSession({ title: "First page" })],
							nextCursor: "page-2",
						});
			}),
		);
		const { user } = await openTheTab();

		await screen.findByRole("heading", { name: "First page" });
		await user.click(screen.getByRole("button", { name: "Load more" }));

		expect(
			await screen.findByRole("heading", { name: "Second page" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "First page" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Load more" }),
		).not.toBeInTheDocument();
	});

	it("says when there are no open Sessions", async () => {
		await openTheTab();

		expect(
			await screen.findByText("No open sessions right now"),
		).toBeInTheDocument();
	});

	it("sends a Session Request and shows that it was sent", async () => {
		const session = openSession({ title: "Talk about food" });
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({ items: [session], nextCursor: null }),
			),
			http.post("/api/sessions/{sessionId}/requests", ({ params, response }) =>
				response(201).json({
					...mySessionRequest(session),
					sessionId: params.sessionId,
				}),
			),
		);
		const { user, requests } = await openTheTab();

		const card = within(
			await screen.findByRole("article", { name: "Talk about food" }),
		);
		await user.click(
			card.getByRole("button", { name: "Request this session" }),
		);

		expect(await card.findByText("Request sent")).toBeInTheDocument();
		expect(
			card.queryByRole("button", { name: "Request this session" }),
		).not.toBeInTheDocument();
		expect(
			requests.filter(
				(request) =>
					request.method === "POST" &&
					request.url.endsWith(`/api/sessions/${session.sessionId}/requests`),
			),
		).toHaveLength(1);
	});

	it("shows a new request in Sessions, Sent by you", async () => {
		const session = openSession({
			title: "Talk about food",
			startsAt: "2030-01-10T11:00:00.000Z",
		});
		let sent: ReturnType<typeof mySessionRequest>[] = [];
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({ items: [session], nextCursor: null }),
			),
			http.get("/api/me/session-requests", ({ response }) =>
				response(200).json({ items: sent, nextCursor: null }),
			),
			http.post("/api/sessions/{sessionId}/requests", ({ response }) => {
				const request = mySessionRequest(session);
				sent = [request];
				return response(201).json(request);
			}),
		);
		const { user } = await openTheTab();

		const card = within(
			await screen.findByRole("article", { name: "Talk about food" }),
		);
		await user.click(
			await card.findByRole("button", { name: "Request this session" }),
		);
		await card.findByText("Request sent");
		await user.click(
			within(screen.getByRole("navigation", { name: "Main" })).getByRole(
				"link",
				{ name: /^Sessions/ },
			),
		);

		const sentByYou = await screen.findByRole("list", { name: "Sent by you" });
		expect(
			within(sentByYou).getByText(/you asked to join Talk about food/),
		).toBeInTheDocument();
	});

	it("can't request a Session the viewer already has an Active Session Request for", async () => {
		const pending = openSession({ title: "Already pending" });
		const declined = openSession({ title: "Declined before" });
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({ items: [pending, declined], nextCursor: null }),
			),
			http.get("/api/me/session-requests", ({ request, response }) =>
				new URL(request.url).searchParams.get("cursor") === "page-2"
					? response(200).json({
							items: [mySessionRequest(pending, { status: "pending" })],
							nextCursor: null,
						})
					: response(200).json({
							items: [mySessionRequest(declined, { status: "declined" })],
							nextCursor: "page-2",
						}),
			),
		);

		await openTheTab();

		const pendingCard = within(
			await screen.findByRole("article", { name: "Already pending" }),
		);
		expect(await pendingCard.findByText("Request sent")).toBeInTheDocument();
		expect(
			pendingCard.queryByRole("button", { name: "Request this session" }),
		).not.toBeInTheDocument();

		const declinedCard = within(
			screen.getByRole("article", { name: "Declined before" }),
		);
		expect(
			declinedCard.getByRole("button", { name: "Request this session" }),
		).toBeEnabled();
	});

	it("doesn't offer to request the viewer's own Session", async () => {
		const mine = openSession({
			title: "My session",
			ownerId: profiles.owner.userId,
		});
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({ items: [mine], nextCursor: null }),
			),
		);

		await openTheTab("owner");

		const card = within(
			await screen.findByRole("article", { name: "My session" }),
		);
		expect(await card.findByText("This is your session.")).toBeInTheDocument();
		expect(
			card.queryByRole("button", { name: "Request this session" }),
		).not.toBeInTheDocument();
	});

	it("explains in plain language why a request was refused, such as an overlap with a Commitment", async () => {
		const session = openSession({ title: "Talk about food" });
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({ items: [session], nextCursor: null }),
			),
			http.post("/api/sessions/{sessionId}/requests", ({ response }) =>
				response(409).json({
					message: "You already have an active session during this time.",
				}),
			),
		);
		const { user } = await openTheTab();

		const card = within(
			await screen.findByRole("article", { name: "Talk about food" }),
		);
		await user.click(
			card.getByRole("button", { name: "Request this session" }),
		);

		expect(
			await card.findByText("Couldn't request this session"),
		).toBeInTheDocument();
		expect(
			card.getByText("You already have an active session during this time."),
		).toBeInTheDocument();
		expect(card.queryByText("Request sent")).not.toBeInTheDocument();
		expect(
			card.getByRole("button", { name: "Request this session" }),
		).toBeEnabled();
	});

	it("says when the viewer's own requests couldn't be loaded", async () => {
		server.use(
			http.get("/api/sessions", ({ response }) =>
				response(200).json({
					items: [openSession({ title: "Talk about food" })],
					nextCursor: null,
				}),
			),
			http.get("/api/me/session-requests", ({ response }) =>
				response(429).json({
					message: "Too many requests. Please try again later.",
				}),
			),
		);
		await openTheTab();

		const alert = await screen.findByRole("alert");
		expect(
			within(alert).getByText("Couldn't check your requests"),
		).toBeInTheDocument();
		expect(
			within(alert).getByText(
				"Too many requests. Please try again later. Requesting is unavailable until this loads.",
			),
		).toBeInTheDocument();
		expect(
			screen.getByRole("article", { name: "Talk about food" }),
		).toBeInTheDocument();
	});
});
