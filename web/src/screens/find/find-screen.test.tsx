import { screen, within } from "@testing-library/react";

import { availabilitySummary, ownerEntry } from "@/test/fixtures/owners";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { profiles } from "@/test/fixtures/personas";
import { renderApp } from "@/test/render-app";

describe("Find, People", () => {
	it("shows one card per Owner, with a badge per matching Availability and their weekdays", async () => {
		const akari = ownerEntry(
			{
				displayName: "Akari Tanaka",
				bio: "Happy to go slowly. I like talking about food and trains.",
				nativeLanguage: "日本語",
				learningLanguage: "Español",
				timezone: "Asia/Tokyo",
			},
			[
				availabilitySummary({ weekdays: [1, 3] }),
				availabilitySummary({ weekdays: [3, 6] }),
			],
		);
		const mei = ownerEntry(
			{ displayName: "Mei Kobayashi", timezone: "America/Lima" },
			[availabilitySummary({ weekdays: [7] })],
		);
		server.use(
			http.get("/api/owners", ({ response }) =>
				response(200).json({ items: [akari, mei], nextCursor: null }),
			),
		);

		const { requests } = renderApp({ route: "/find", as: "requester" });

		const cards = await screen.findAllByRole("article");
		expect(cards).toHaveLength(2);

		const akariCard = within(cards[0]!);
		expect(
			akariCard.getByRole("heading", { name: "Akari Tanaka" }),
		).toBeInTheDocument();
		expect(akariCard.getByText("AT")).toBeInTheDocument();
		expect(akariCard.getByText(/Tokyo/)).toBeInTheDocument();
		expect(
			akariCard.getByText(
				"Happy to go slowly. I like talking about food and trains.",
			),
		).toBeInTheDocument();
		expect(akariCard.getByText("Speaks · 日本語")).toBeInTheDocument();
		expect(akariCard.getByText("Learning · Español")).toBeInTheDocument();
		expect(akariCard.getAllByText("日本語 · help in Español")).toHaveLength(2);
		expect(akariCard.getByText("Mon · Wed · Sat")).toBeInTheDocument();
		expect(
			akariCard.getByRole("link", { name: "Show availability" }),
		).toHaveAttribute("href", `/owners/${akari.owner.userId}`);

		const meiCard = within(cards[1]!);
		expect(meiCard.getAllByText("日本語 · help in Español")).toHaveLength(1);
		expect(meiCard.getByText("Sun")).toBeInTheDocument();

		const ownersRequest = requests.find((request) =>
			request.url.includes("/api/owners"),
		);
		const query = new URL(ownersRequest!.url).searchParams;
		expect(query.get("targetLanguage")).toBe("日本語");
		expect(query.get("helpLanguage")).toBe("Español");
		expect(
			screen.getByText(
				(_, element) =>
					element?.tagName === "P" &&
					element.textContent ===
						"Showing people who speak 日本語 and are learning Español.",
			),
		).toBeInTheDocument();
	});

	it("opens the Owner page from Show availability", async () => {
		const akari = ownerEntry({ displayName: "Akari Tanaka" });
		server.use(
			http.get("/api/owners", ({ response }) =>
				response(200).json({ items: [akari], nextCursor: null }),
			),
		);
		const { user, currentPath } = renderApp({
			route: "/find",
			as: "requester",
		});

		await user.click(
			await screen.findByRole("link", { name: "Show availability" }),
		);

		expect(currentPath()).toBe(`/owners/${akari.owner.userId}`);
	});

	it("loads the next page of Owners with Load more", async () => {
		server.use(
			http.get("/api/owners", ({ request, response }) => {
				const cursor = new URL(request.url).searchParams.get("cursor");
				return cursor === "page-2"
					? response(200).json({
							items: [ownerEntry({ displayName: "Kenji Ito" })],
							nextCursor: null,
						})
					: response(200).json({
							items: [ownerEntry({ displayName: "Akari Tanaka" })],
							nextCursor: "page-2",
						});
			}),
		);
		const { user } = renderApp({ route: "/find", as: "requester" });

		await screen.findByRole("heading", { name: "Akari Tanaka" });
		await user.click(screen.getByRole("button", { name: "Load more" }));

		expect(
			await screen.findByRole("heading", { name: "Kenji Ito" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("heading", { name: "Akari Tanaka" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Load more" }),
		).not.toBeInTheDocument();
	});

	it("says when nobody matches, with a link to change languages", async () => {
		const { user, currentPath } = renderApp({
			route: "/find",
			as: "requester",
		});

		expect(
			await screen.findByText("No one matches your languages yet"),
		).toBeInTheDocument();

		await user.click(
			screen.getByRole("link", { name: "Change your languages" }),
		);
		expect(currentPath()).toBe("/profile");
	});

	it("links Edit languages to the Profile", async () => {
		const { user, currentPath } = renderApp({
			route: "/find",
			as: "requester",
		});

		await user.click(
			await screen.findByRole("link", { name: "Edit languages" }),
		);

		expect(currentPath()).toBe("/profile");
	});

	it("asks for both languages before matching, without listing Owners", async () => {
		server.use(
			http.get("/api/me/profile", ({ response }) =>
				response(200).json({ ...profiles.other, learningLanguage: null }),
			),
		);
		const { user, currentPath, requests } = renderApp({
			route: "/find",
			as: "other",
		});

		expect(
			await screen.findByText(/Add your Native Language and Learning Language/),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("link", { name: "Edit languages" }),
		).not.toBeInTheDocument();
		expect(
			requests.some((request) => request.url.includes("/api/owners")),
		).toBe(false);

		await user.click(screen.getByRole("link", { name: "Set your languages" }));
		expect(currentPath()).toBe("/profile");
	});
});
