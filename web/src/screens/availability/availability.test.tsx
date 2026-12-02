import { screen, waitFor, within } from "@testing-library/react";

import type { ApiSchemas } from "@/api/client";
import {
	ownerAvailability,
	ownerSecondAvailability,
} from "@/test/fixtures/availabilities";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type Availability = ApiSchemas["Availability"];

function givenMyAvailabilities(items: Availability[]) {
	server.use(
		http.get("/api/me/availabilities", ({ response }) =>
			response(200).json({ items, nextCursor: null }),
		),
	);
}

describe("Availability", () => {
	it("shows the first Availability's weekly hours in the Owner's time zone", async () => {
		givenMyAvailabilities([ownerAvailability]);
		renderApp({ route: "/availability", as: "owner" });

		const weeklyHours = await screen.findByRole("region", {
			name: "Weekly hours",
		});
		expect(
			within(weeklyHours).getByText("6.5h open each week · Tokyo time"),
		).toBeInTheDocument();
		expect(
			within(weeklyHours).getByRole("button", { name: /monday/i }),
		).toHaveTextContent("2h");
		expect(
			within(weeklyHours).getByRole("button", { name: /tuesday/i }),
		).toHaveTextContent("–");
	});

	it("edits windows and Session details, then saves them to the Availability", async () => {
		givenMyAvailabilities([ownerAvailability]);
		server.use(
			http.patch(
				"/api/availabilities/{availabilityId}",
				async ({ request, response }) =>
					response(200).json({
						...ownerAvailability,
						...(await request.json()),
					}),
			),
		);
		const { user, requests } = renderApp({
			route: "/availability",
			as: "owner",
		});
		const weeklyHours = await screen.findByRole("region", {
			name: "Weekly hours",
		});

		// Monday: 19:00–21:00 becomes 18:30–21:00.
		const from = within(weeklyHours).getByLabelText("From");
		await user.clear(from);
		await user.type(from, "18:30");
		// Tuesday: add a window (19:00–20:00 by default).
		await user.click(
			within(weeklyHours).getByRole("button", { name: /tuesday/i }),
		);
		expect(
			within(weeklyHours).getByText(/closed\. add a window/i),
		).toBeInTheDocument();
		await user.click(
			within(weeklyHours).getByRole("button", { name: "Add window" }),
		);
		// Saturday: remove its only window.
		await user.click(
			within(weeklyHours).getByRole("button", { name: /saturday/i }),
		);
		await user.click(
			within(weeklyHours).getByRole("button", { name: "Remove window" }),
		);

		expect(
			within(weeklyHours).getByText("5.5h open each week · Tokyo time"),
		).toBeInTheDocument();

		const details = screen.getByRole("region", { name: "Session details" });
		await user.click(within(details).getByRole("button", { name: "45 min" }));
		await user.click(within(details).getByRole("button", { name: "30 min" }));
		await user.selectOptions(
			within(details).getByLabelText("Minimum notice"),
			"48 hours",
		);
		await user.selectOptions(
			within(details).getByLabelText("Practise"),
			"English",
		);
		const link = within(details).getByLabelText("Meeting link");
		await user.clear(link);
		await user.type(link, "https://meet.example.test/new-room");
		await user.click(
			within(details).getByRole("button", { name: "Save availability" }),
		);

		expect(await within(details).findByRole("status")).toHaveTextContent(
			"Availability published",
		);
		const patch = requests.find((r) => r.method === "PATCH");
		expect(patch?.url).toMatch(
			`/api/availabilities/${ownerAvailability.availabilityId}`,
		);
		expect(await patch?.json()).toEqual({
			targetLanguage: "English",
			helpLanguage: "Español",
			allowedDurations: [45, 60],
			minimumNoticeHours: 48,
			meetingLink: "https://meet.example.test/new-room",
			description: "Relaxed conversation about daily life.",
			windows: [
				{ weekday: 1, startTime: "18:30", endTime: "21:00" },
				{ weekday: 2, startTime: "19:00", endTime: "20:00" },
				{ weekday: 3, startTime: "19:00", endTime: "21:00" },
			],
		});
	});

	it("shows the API's validation errors next to the fields they belong to", async () => {
		givenMyAvailabilities([ownerAvailability]);
		server.use(
			http.patch("/api/availabilities/{availabilityId}", ({ response }) =>
				response(400).json({
					message: "Invalid availability.",
					errors: {
						formErrors: [],
						fieldErrors: {
							meetingLink: ["Meeting link must use HTTP or HTTPS"],
							windows: ["Windows on the same weekday must not overlap"],
						},
					},
				}),
			),
		);
		const { user } = renderApp({ route: "/availability", as: "owner" });

		await user.click(
			await screen.findByRole("button", { name: "Save availability" }),
		);

		expect(
			await screen.findByLabelText("Meeting link"),
		).toHaveAccessibleDescription(
			expect.stringContaining("Meeting link must use HTTP or HTTPS"),
		);
		expect(
			within(screen.getByRole("region", { name: "Weekly hours" })).getByText(
				"Windows on the same weekday must not overlap",
			),
		).toBeInTheDocument();
		expect(
			screen.queryByText("Availability published"),
		).not.toBeInTheDocument();
	});

	describe("first-time state", () => {
		it("offers starting points when the Owner has no Availability", async () => {
			renderApp({ route: "/availability", as: "owner" });

			expect(
				await screen.findByRole("heading", { name: "No weekly hours yet" }),
			).toBeInTheDocument();
			for (const name of [
				/weekday evenings/i,
				/weekend mornings/i,
				/start from scratch/i,
			]) {
				expect(screen.getByRole("button", { name })).toBeEnabled();
			}
			expect(
				screen.queryByRole("region", { name: "Weekly hours" }),
			).not.toBeInTheDocument();
		});

		it("prefills weekday evenings and publishes a new Availability", async () => {
			let created: Availability | undefined;
			server.use(
				http.post("/api/availabilities", async ({ request, response }) => {
					const body = await request.json();
					created = {
						...ownerAvailability,
						...body,
						availabilityId: "10000000-0000-4000-8000-000000000099",
						allowedDurations: body.allowedDurations ?? [30, 60],
						minimumNoticeHours: body.minimumNoticeHours ?? 12,
					};
					return response(201).json({
						availabilityId: created.availabilityId,
					});
				}),
				http.get("/api/me/availabilities", ({ response }) =>
					response(200).json({
						items: created ? [created] : [],
						nextCursor: null,
					}),
				),
			);
			const { user, requests } = renderApp({
				route: "/availability",
				as: "owner",
			});

			await user.click(
				await screen.findByRole("button", { name: /weekday evenings/i }),
			);

			const weeklyHours = screen.getByRole("region", { name: "Weekly hours" });
			expect(
				within(weeklyHours).getByText("10h open each week · Tokyo time"),
			).toBeInTheDocument();
			expect(
				within(weeklyHours).getByRole("button", { name: /friday/i }),
			).toHaveTextContent("2h");
			expect(
				within(weeklyHours).getByRole("button", { name: /saturday/i }),
			).toHaveTextContent("–");

			const details = screen.getByRole("region", { name: "Session details" });
			// A new Availability practises the Owner's Native Language with help
			// in their Learning Language.
			expect(within(details).getByLabelText("Practise")).toHaveValue("日本語");
			expect(within(details).getByLabelText("Help in")).toHaveValue("Español");
			await user.type(
				within(details).getByLabelText("Meeting link"),
				"https://meet.example.test/akari",
			);
			await user.type(
				within(details).getByLabelText("What to expect"),
				"Casual chat.",
			);
			await user.click(
				within(details).getByRole("button", { name: "Save availability" }),
			);

			expect(await within(details).findByRole("status")).toHaveTextContent(
				"Availability published",
			);
			const post = requests.find(
				(r) => r.method === "POST" && r.url.endsWith("/api/availabilities"),
			);
			expect(await post?.json()).toEqual({
				targetLanguage: "日本語",
				helpLanguage: "Español",
				allowedDurations: [30, 60],
				minimumNoticeHours: 12,
				meetingLink: "https://meet.example.test/akari",
				description: "Casual chat.",
				windows: [1, 2, 3, 4, 5].map((weekday) => ({
					weekday,
					startTime: "19:00",
					endTime: "21:00",
				})),
			});

			// Saving again edits the Availability it just published.
			await user.click(
				within(details).getByRole("button", { name: "Save availability" }),
			);
			await waitFor(() =>
				expect(requests.some((r) => r.method === "PATCH")).toBe(true),
			);
			expect(requests.find((r) => r.method === "PATCH")?.url).toMatch(
				"/api/availabilities/10000000-0000-4000-8000-000000000099",
			);
		});

		it("prefills weekend mornings", async () => {
			const { user } = renderApp({ route: "/availability", as: "owner" });

			await user.click(
				await screen.findByRole("button", { name: /weekend mornings/i }),
			);

			const weeklyHours = screen.getByRole("region", { name: "Weekly hours" });
			expect(
				within(weeklyHours).getByText("4h open each week · Tokyo time"),
			).toBeInTheDocument();
			expect(
				within(weeklyHours).getByRole("button", { name: /sunday/i }),
			).toHaveTextContent("2h");
			expect(
				within(weeklyHours).getByRole("button", { name: /monday/i }),
			).toHaveTextContent("–");
		});

		it("starts from scratch with no windows", async () => {
			const { user } = renderApp({ route: "/availability", as: "owner" });

			await user.click(
				await screen.findByRole("button", { name: /start from scratch/i }),
			);

			const weeklyHours = screen.getByRole("region", { name: "Weekly hours" });
			expect(
				within(weeklyHours).getByText("0h open each week · Tokyo time"),
			).toBeInTheDocument();
			expect(
				within(weeklyHours).getByText(/closed\. add a window/i),
			).toBeInTheDocument();
		});
	});

	describe("without a Profile time zone", () => {
		it("asks for a time zone first, links to Profile and blocks the starting points", async () => {
			const { user, currentPath } = renderApp({
				route: "/availability",
				as: "other",
			});

			const alert = await screen.findByRole("alert");
			expect(alert).toHaveTextContent("Add your time zone first");
			for (const name of [
				/weekday evenings/i,
				/weekend mornings/i,
				/start from scratch/i,
			]) {
				expect(screen.getByRole("button", { name })).toBeDisabled();
			}

			await user.click(
				within(alert).getByRole("link", { name: "Go to profile" }),
			);
			expect(currentPath()).toBe("/profile");
		});

		it("blocks publishing an existing Availability", async () => {
			givenMyAvailabilities([ownerAvailability]);
			renderApp({ route: "/availability", as: "other" });

			expect(
				await screen.findByText("Add your time zone first"),
			).toBeInTheDocument();
			expect(
				screen.getByRole("button", { name: "Save availability" }),
			).toBeDisabled();
		});
	});

	it("has no tabs with a single Availability", async () => {
		givenMyAvailabilities([ownerAvailability]);
		renderApp({ route: "/availability", as: "owner" });

		expect(
			await screen.findByRole("region", { name: "Weekly hours" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
		expect(screen.queryByRole("tab")).not.toBeInTheDocument();
	});

	it("publishes a second Availability from the New availability tab", async () => {
		const second = {
			...ownerSecondAvailability,
			availabilityId: "10000000-0000-4000-8000-000000000099",
		};
		let items = [ownerAvailability];
		server.use(
			http.get("/api/me/availabilities", ({ response }) =>
				response(200).json({ items, nextCursor: null }),
			),
			http.post("/api/availabilities", ({ response }) => {
				items = [second, ...items];
				return response(201).json({ availabilityId: second.availabilityId });
			}),
		);
		const { user, requests } = renderApp({
			route: "/availability",
			as: "owner",
		});

		await user.click(
			await screen.findByRole("button", { name: "New availability" }),
		);

		const tabs = screen.getByRole("tablist");
		expect(
			within(tabs).getByRole("tab", { name: "New availability" }),
		).toHaveAttribute("aria-selected", "true");
		await user.click(screen.getByRole("button", { name: /weekend mornings/i }));
		const details = screen.getByRole("region", { name: "Session details" });
		await user.selectOptions(
			within(details).getByLabelText("Practise"),
			"English",
		);
		await user.selectOptions(
			within(details).getByLabelText("Help in"),
			"日本語",
		);
		await user.type(
			within(details).getByLabelText("Meeting link"),
			"https://meet.example.test/akari-english",
		);
		await user.click(
			within(details).getByRole("button", { name: "Save availability" }),
		);

		expect(await within(details).findByRole("status")).toHaveTextContent(
			"Availability published",
		);
		await waitFor(() =>
			expect(
				within(screen.getByRole("tablist"))
					.getAllByRole("tab")
					.map((tab) => tab.textContent),
			).toEqual([
				"English · help in 日本語",
				"日本語 · help in Español",
				"New availability",
			]),
		);
		expect(
			screen.getByRole("tab", { name: "English · help in 日本語" }),
		).toHaveAttribute("aria-selected", "true");
		// Still the same editor: it keeps its confirmation.
		expect(screen.getByRole("status")).toHaveTextContent(
			"Availability published",
		);
		const post = requests.find((r) => r.method === "POST");
		expect(await post?.json()).toMatchObject({
			targetLanguage: "English",
			helpLanguage: "日本語",
			windows: [6, 7].map((weekday) => ({
				weekday,
				startTime: "09:00",
				endTime: "11:00",
			})),
		});
	});

	describe("deleting", () => {
		function givenDeletableAvailabilities(initial: Availability[]) {
			let items = initial;
			server.use(
				http.get("/api/me/availabilities", ({ response }) =>
					response(200).json({ items, nextCursor: null }),
				),
				http.delete(
					"/api/availabilities/{availabilityId}",
					({ params, response }) => {
						items = items.filter(
							(a) => a.availabilityId !== params.availabilityId,
						);
						return response(204).empty();
					},
				),
			);
		}

		it("deletes the selected Availability after confirming, then shows the one left", async () => {
			givenDeletableAvailabilities([
				ownerAvailability,
				ownerSecondAvailability,
			]);
			const { user, requests } = renderApp({
				route: "/availability",
				as: "owner",
			});
			await user.click(
				await screen.findByRole("tab", { name: "English · help in 日本語" }),
			);

			// "Keep availability" keeps it.
			await user.click(
				screen.getByRole("button", { name: "Delete availability" }),
			);
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Keep availability",
				}),
			);
			expect(requests.some((r) => r.method === "DELETE")).toBe(false);

			await user.click(
				screen.getByRole("button", { name: "Delete availability" }),
			);
			const dialog = screen.getByRole("alertdialog");
			expect(dialog).toHaveTextContent("English · help in 日本語");
			await user.click(within(dialog).getByRole("button", { name: "Delete" }));

			await waitFor(() =>
				expect(screen.queryByRole("tablist")).not.toBeInTheDocument(),
			);
			expect(
				screen.getByText("6.5h open each week · Tokyo time"),
			).toBeInTheDocument();
			expect(requests.find((r) => r.method === "DELETE")?.url).toMatch(
				`/api/availabilities/${ownerSecondAvailability.availabilityId}`,
			);
		});

		it("returns to the first-time state after deleting the only Availability", async () => {
			givenDeletableAvailabilities([ownerAvailability]);
			const { user } = renderApp({ route: "/availability", as: "owner" });

			await user.click(
				await screen.findByRole("button", { name: "Delete availability" }),
			);
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Delete",
				}),
			);

			expect(
				await screen.findByRole("heading", { name: "No weekly hours yet" }),
			).toBeInTheDocument();
			expect(
				screen.queryByRole("button", { name: "Delete availability" }),
			).not.toBeInTheDocument();
		});

		it("shows the API's message when deleting fails", async () => {
			givenMyAvailabilities([ownerAvailability]);
			server.use(
				http.delete("/api/availabilities/{availabilityId}", ({ response }) =>
					response(403).json({
						message: "Only the owner can delete this Availability.",
					}),
				),
			);
			const { user } = renderApp({ route: "/availability", as: "owner" });

			await user.click(
				await screen.findByRole("button", { name: "Delete availability" }),
			);
			await user.click(
				within(screen.getByRole("alertdialog")).getByRole("button", {
					name: "Delete",
				}),
			);

			expect(
				await within(screen.getByRole("alertdialog")).findByText(
					"Only the owner can delete this Availability.",
				),
			).toBeInTheDocument();
		});
	});

	describe("several Availabilities", () => {
		it("shows one tab per Availability, labelled by its language pair", async () => {
			givenMyAvailabilities([ownerAvailability, ownerSecondAvailability]);
			const { user } = renderApp({ route: "/availability", as: "owner" });

			const tabs = await screen.findByRole("tablist");
			expect(
				within(tabs)
					.getAllByRole("tab")
					.map((tab) => tab.textContent),
			).toEqual([
				"日本語 · help in Español",
				"English · help in 日本語",
				"New availability",
			]);
			expect(
				within(tabs).getByRole("tab", { name: "日本語 · help in Español" }),
			).toHaveAttribute("aria-selected", "true");
			expect(
				screen.getByText("6.5h open each week · Tokyo time"),
			).toBeInTheDocument();

			await user.click(
				within(tabs).getByRole("tab", { name: "English · help in 日本語" }),
			);

			const panel = screen.getByRole("tabpanel");
			expect(
				within(panel).getByText("1h open each week · Tokyo time"),
			).toBeInTheDocument();
			expect(within(panel).getByLabelText("Practise")).toHaveValue("English");
			expect(within(panel).getByLabelText("Meeting link")).toHaveValue(
				"https://meet.example.test/akari-english",
			);
		});

		it("keeps unsaved edits when switching tabs", async () => {
			givenMyAvailabilities([ownerAvailability, ownerSecondAvailability]);
			const { user } = renderApp({ route: "/availability", as: "owner" });
			const tabs = await screen.findByRole("tablist");

			const link = within(screen.getByRole("tabpanel")).getByLabelText(
				"Meeting link",
			);
			await user.clear(link);
			await user.type(link, "https://meet.example.test/unsaved");
			await user.click(
				within(tabs).getByRole("tab", { name: "English · help in 日本語" }),
			);
			expect(
				within(screen.getByRole("tabpanel")).getByLabelText("Meeting link"),
			).toHaveValue("https://meet.example.test/akari-english");
			await user.click(
				within(tabs).getByRole("tab", { name: "日本語 · help in Español" }),
			);

			expect(
				within(screen.getByRole("tabpanel")).getByLabelText("Meeting link"),
			).toHaveValue("https://meet.example.test/unsaved");
		});
	});

	it("shows the API's message when saving fails for another reason", async () => {
		givenMyAvailabilities([ownerAvailability]);
		server.use(
			http.patch("/api/availabilities/{availabilityId}", ({ response }) =>
				response(403).json({
					message: "Only the owner can update this Availability.",
				}),
			),
		);
		const { user } = renderApp({ route: "/availability", as: "owner" });

		await user.click(
			await screen.findByRole("button", { name: "Save availability" }),
		);

		expect(
			await screen.findByText("Only the owner can update this Availability."),
		).toBeInTheDocument();
	});
});
