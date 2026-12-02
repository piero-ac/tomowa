import { screen, waitFor, within } from "@testing-library/react";

import type { ApiSchemas } from "@/api/client";
import { availability, publicProfile } from "@/test/fixtures/owners";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

type Availability = ApiSchemas["Availability"];
type Openings = ApiSchemas["Openings"][];

// 07:00 on Wed, Dec 2 in Lima (the requester's zone, UTC−5); 21:00 in Tokyo.
const NOW = new Date("2026-12-02T12:00:00Z");

const akari = publicProfile({
	displayName: "Akari Tanaka",
	bio: "Happy to go slowly. I like talking about food, trains and everyday life.",
	nativeLanguage: "日本語",
	learningLanguage: "Español",
	timezone: "Asia/Tokyo",
});

const japaneseEvenings = availability(akari, {
	targetLanguage: "日本語",
	helpLanguage: "Español",
	allowedDurations: [30, 60],
	minimumNoticeHours: 24,
	windows: [
		{ weekday: 1, startTime: "20:00", endTime: "22:00" },
		{ weekday: 4, startTime: "20:00", endTime: "22:00" },
	],
});

// In Lima: Thu, Dec 3 at 6:00 am and 6:30 am (8:00 pm and 8:30 pm in Tokyo),
// and Fri, Dec 4 at 8:00 pm (10:00 am on Dec 5 in Tokyo).
const eveningOpenings: Openings = [
	{
		durationMinutes: 30,
		startsAt: [
			"2026-12-03T11:00:00Z",
			"2026-12-03T11:30:00Z",
			"2026-12-05T01:00:00Z",
		],
	},
	{ durationMinutes: 60, startsAt: ["2026-12-03T11:00:00Z"] },
];

function serveOwner(
	owner: ApiSchemas["PublicProfile"],
	availabilities: Availability[],
	openingsById: Record<string, Openings | (() => Openings)> = {},
) {
	server.use(
		http.get("/api/owners/{ownerId}/availabilities", ({ params, response }) =>
			params.ownerId === owner.userId
				? response(200).json({ owner, availabilities })
				: response(404).json({ message: "Owner not found." }),
		),
		http.get(
			"/api/availabilities/{availabilityId}/openings",
			({ params, response }) => {
				const openings = openingsById[params.availabilityId];
				return response(200).json(
					typeof openings === "function" ? openings() : (openings ?? []),
				);
			},
		),
	);
}

/** What `POST .../requests` answers; the screen only needs the 201. */
function pendingProposal(): ApiSchemas["SessionRequest"] {
	return {
		requestId: crypto.randomUUID(),
		sessionId: null,
		availabilityId: japaneseEvenings.availabilityId,
		proposedStartsAt: "2026-12-03T11:30:00.000Z",
		proposedDurationMinutes: 30,
		requesterId: "00000000-0000-4000-8000-000000000002",
		status: "pending",
		message: null,
		createdAt: NOW.toISOString(),
		respondedAt: null,
		updatedAt: NOW.toISOString(),
	};
}

function openOwnerPage(owner = akari) {
	return renderApp({ route: `/owners/${owner.userId}`, as: "requester" });
}

const dayGroup = () => screen.getByRole("radiogroup", { name: "Day" });
const lengthGroup = () => screen.getByRole("radiogroup", { name: "Length" });
const openingsGroup = () =>
	screen.getByRole("radiogroup", { name: "Openings" });

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(NOW);
});

afterEach(() => {
	vi.useRealTimers();
});

describe("Owner page", () => {
	it("shows the Owner, how far ahead of the viewer they are, and the Availability's conditions", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		const { user, currentPath } = openOwnerPage();

		expect(
			await screen.findByRole("heading", { name: "Akari Tanaka" }),
		).toBeInTheDocument();
		expect(
			screen.getByText("Tokyo · UTC+9 · 14 h ahead of you"),
		).toBeInTheDocument();
		expect(screen.getByText(/I like talking about food/)).toBeInTheDocument();
		expect(screen.getByText("Speaks · 日本語")).toBeInTheDocument();
		expect(screen.getByText("Learning · Español")).toBeInTheDocument();
		expect(
			screen.getByText(
				(_, element) =>
					element?.tagName === "P" &&
					element.textContent === "Practise 日本語, with help in Español",
			),
		).toBeInTheDocument();
		expect(
			screen.getByText("Mon, Thu · needs 24 hours' notice"),
		).toBeInTheDocument();
		expect(
			screen.getByText("Times are shown in your time zone, Lima."),
		).toBeInTheDocument();
		// A single Availability has no tabs.
		expect(screen.queryByRole("tablist")).not.toBeInTheDocument();

		await user.click(screen.getByRole("link", { name: "Back to results" }));
		expect(currentPath()).toBe("/find");
	});

	it("puts matching Availabilities first as tabs and preselects the first match", async () => {
		const englishWeekends = availability(akari, {
			targetLanguage: "English",
			helpLanguage: "日本語",
			minimumNoticeHours: 0,
			windows: [{ weekday: 6, startTime: "09:00", endTime: "12:00" }],
		});
		const japaneseMornings = availability(akari, {
			targetLanguage: "日本語",
			helpLanguage: "Español",
			minimumNoticeHours: 2,
			windows: [{ weekday: 2, startTime: "07:00", endTime: "09:00" }],
		});
		serveOwner(akari, [englishWeekends, japaneseEvenings, japaneseMornings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
			[englishWeekends.availabilityId]: [
				{ durationMinutes: 30, startsAt: ["2026-12-05T00:00:00Z"] },
				{ durationMinutes: 60, startsAt: [] },
			],
		});
		const { user, requests } = openOwnerPage();

		const tabs = await screen.findAllByRole("tab");
		expect(tabs.map((tab) => tab.textContent)).toEqual([
			"日本語 · help in Español",
			"日本語 · help in Español",
			"English · help in 日本語",
		]);
		expect(tabs[0]).toHaveAttribute("aria-selected", "true");
		expect(
			screen.getByText("Mon, Thu · needs 24 hours' notice"),
		).toBeInTheDocument();
		expect(
			await within(openingsGroup()).findByRole("radio", { name: /6:00 am/ }),
		).toBeInTheDocument();

		await user.click(tabs[2]!);

		expect(screen.getByText("Sat · no minimum notice")).toBeInTheDocument();
		expect(
			await within(openingsGroup()).findByRole("radio", { name: /7:00 pm/ }),
		).toBeInTheDocument();
		expect(
			requests.some((request) =>
				request.url.endsWith(
					`/api/availabilities/${englishWeekends.availabilityId}/openings`,
				),
			),
		).toBe(true);
	});

	it("shows a day strip over the 4-week window and the Openings for the chosen day and length in the viewer's zone", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		const { user } = openOwnerPage();

		await screen.findByRole("radiogroup", { name: "Day" });
		// Wed, Dec 2 (today in Lima) through Wed, Dec 30 (4 weeks from now).
		const days = within(dayGroup()).getAllByRole("radio");
		expect(days).toHaveLength(29);
		expect(days[0]).toHaveAccessibleName("Wed, Dec 2");
		expect(days.at(-1)).toHaveAccessibleName("Wed, Dec 30");

		// The first day with Openings and the shortest length start selected.
		expect(
			within(dayGroup()).getByRole("radio", { name: "Thu, Dec 3" }),
		).toBeChecked();
		expect(
			within(lengthGroup()).getByRole("radio", { name: "30 min" }),
		).toBeChecked();
		expect(
			within(lengthGroup())
				.getAllByRole("radio")
				.map((radio) => radio.textContent),
		).toEqual(["30 min", "60 min"]);
		expect(
			within(openingsGroup())
				.getAllByRole("radio")
				.map((radio) => radio.textContent),
		).toEqual(["6:00 am8:00 pm in Tokyo", "6:30 am8:30 pm in Tokyo"]);

		await user.click(
			within(dayGroup()).getByRole("radio", { name: "Fri, Dec 4" }),
		);
		expect(
			within(openingsGroup())
				.getAllByRole("radio")
				.map((radio) => radio.textContent),
		).toEqual(["8:00 pm10:00 am in Tokyo"]);

		await user.click(
			within(dayGroup()).getByRole("radio", { name: "Thu, Dec 3" }),
		);
		await user.click(
			within(lengthGroup()).getByRole("radio", { name: "60 min" }),
		);
		expect(
			within(openingsGroup())
				.getAllByRole("radio")
				.map((radio) => radio.textContent),
		).toEqual(["6:00 am8:00 pm in Tokyo"]);
	});

	it("says when a day has no Openings", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		const { user } = openOwnerPage();

		await user.click(await screen.findByRole("radio", { name: "Wed, Dec 2" }));

		expect(
			screen.getByText(
				"No openings this day. Try another day or a shorter length.",
			),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("radiogroup", { name: "Openings" }),
		).not.toBeInTheDocument();
	});

	it("says when the Availability has no Openings in the next 4 weeks", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: [
				{ durationMinutes: 30, startsAt: [] },
				{ durationMinutes: 60, startsAt: [] },
			],
		});
		openOwnerPage();

		expect(
			await screen.findByText("No openings in the next 4 weeks"),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("radiogroup", { name: "Day" }),
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Send request" }),
		).not.toBeInTheDocument();
	});

	it("sends a proposal with an optional note after showing a summary", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		let proposal: unknown;
		server.use(
			http.post(
				"/api/availabilities/{availabilityId}/requests",
				async ({ request, response }) => {
					proposal = await request.json();
					return response(201).json(pendingProposal());
				},
			),
		);
		const { user, currentPath } = openOwnerPage();

		expect(
			await screen.findByRole("radiogroup", { name: "Openings" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Send request" }),
		).not.toBeInTheDocument();

		await user.click(
			within(openingsGroup()).getByRole("radio", { name: /6:30 am/ }),
		);
		await user.type(
			screen.getByRole("textbox", { name: "Note to Akari (optional)" }),
			"Hola!",
		);

		expect(
			screen.getByText("Thu, Dec 3 · 6:30 am – 7:00 am"),
		).toBeInTheDocument();
		expect(screen.getByText("8:30 pm – 9:00 pm in Tokyo")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Send request" }));

		const sent = await screen.findByRole("status");
		expect(within(sent).getByText("Request sent")).toBeInTheDocument();
		expect(
			within(sent).getByText(
				"Akari will approve or decline before it starts. You can Cancel Request until then.",
			),
		).toBeInTheDocument();
		expect(proposal).toEqual({
			startsAt: "2026-12-03T11:30:00Z",
			durationMinutes: 30,
			message: "Hola!",
		});

		await user.click(screen.getByRole("link", { name: "View in Sessions" }));
		expect(currentPath()).toBe("/sessions");
	});

	it("leaves the note out when it's empty", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		let proposal: unknown;
		server.use(
			http.post(
				"/api/availabilities/{availabilityId}/requests",
				async ({ request, response }) => {
					proposal = await request.json();
					return response(201).json(pendingProposal());
				},
			),
		);
		const { user } = openOwnerPage();

		await user.click(
			await within(
				await screen.findByRole("radiogroup", { name: "Openings" }),
			).findByRole("radio", { name: /6:00 am/ }),
		);
		await user.click(screen.getByRole("button", { name: "Send request" }));

		await screen.findByText("Request sent");
		expect(proposal).toEqual({
			startsAt: "2026-12-03T11:00:00Z",
			durationMinutes: 30,
		});
	});

	it("explains when the Opening was taken meanwhile and refreshes the Openings", async () => {
		let taken = false;
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: () =>
				taken
					? [
							{ durationMinutes: 30, startsAt: ["2026-12-03T11:30:00Z"] },
							{ durationMinutes: 60, startsAt: [] },
						]
					: eveningOpenings,
		});
		server.use(
			http.post(
				"/api/availabilities/{availabilityId}/requests",
				({ response }) => {
					taken = true;
					return response(409).json({
						message: "That time is not an Opening.",
						code: "not_an_opening",
					});
				},
			),
		);
		const { user } = openOwnerPage();

		await user.click(
			await within(
				await screen.findByRole("radiogroup", { name: "Openings" }),
			).findByRole("radio", { name: /6:00 am/ }),
		);
		await user.click(screen.getByRole("button", { name: "Send request" }));

		const alert = await screen.findByRole("alert");
		expect(
			within(alert).getByText("That time is no longer available"),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(
				within(openingsGroup())
					.getAllByRole("radio")
					.map((radio) => radio.textContent),
			).toEqual(["6:30 am8:30 pm in Tokyo"]),
		);
		expect(screen.queryByText("Request sent")).not.toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Send request" }),
		).not.toBeInTheDocument();
	});

	it("shows other conflicts as they are and keeps the picked time", async () => {
		serveOwner(akari, [japaneseEvenings], {
			[japaneseEvenings.availabilityId]: eveningOpenings,
		});
		server.use(
			http.post(
				"/api/availabilities/{availabilityId}/requests",
				({ response }) =>
					response(409).json({
						message: "You already have 3 pending requests with this owner.",
					}),
			),
		);
		const { user } = openOwnerPage();

		await user.click(
			await within(
				await screen.findByRole("radiogroup", { name: "Openings" }),
			).findByRole("radio", { name: /6:00 am/ }),
		);
		await user.click(screen.getByRole("button", { name: "Send request" }));

		const alert = await screen.findByRole("alert");
		expect(
			within(alert).getByText("Couldn't send the request"),
		).toBeInTheDocument();
		expect(
			within(alert).getByText(
				"You already have 3 pending requests with this owner.",
			),
		).toBeInTheDocument();
		expect(
			screen.queryByText("That time is no longer available"),
		).not.toBeInTheDocument();
		expect(
			within(openingsGroup()).getByRole("radio", { name: /6:00 am/ }),
		).toBeChecked();
		expect(
			screen.getByRole("button", { name: "Send request" }),
		).toBeInTheDocument();
	});

	it("says when the Owner doesn't exist", async () => {
		serveOwner(akari, []);
		renderApp({ route: `/owners/${crypto.randomUUID()}`, as: "requester" });

		expect(
			await screen.findByText("This person isn't on Tomowa"),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Back to results" }),
		).toBeInTheDocument();
	});
});
