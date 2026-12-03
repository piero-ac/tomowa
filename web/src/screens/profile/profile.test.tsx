import { screen, waitFor, within } from "@testing-library/react";

import { profiles } from "@/test/fixtures/personas";
import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";
import { setSystemColorScheme } from "@/test/system-color-scheme";

async function findSavedForm() {
	return screen.findByRole("textbox", { name: "Display name" });
}

describe("Profile", () => {
	it("edits languages and About you, and saves them to the profile endpoint", async () => {
		const { user, requests } = renderApp({
			route: "/profile",
			as: "requester",
		});

		expect(await findSavedForm()).toHaveValue("Lucía Flores");
		expect(screen.getByRole("textbox", { name: "Username" })).toHaveValue(
			"lucia",
		);
		expect(screen.getByRole("textbox", { name: "Bio" })).toHaveValue(
			"Lima engineer learning Japanese.",
		);

		const speak = screen.getByRole("radiogroup", { name: "I speak" });
		const learn = screen.getByRole("radiogroup", {
			name: "I want to practise",
		});
		expect(within(speak).getByRole("radio", { name: "Español" })).toBeChecked();
		expect(within(learn).getByRole("radio", { name: "日本語" })).toBeChecked();
		expect(
			screen.getByText(
				"You will see people who speak 日本語 and are learning Español.",
			),
		).toBeInTheDocument();

		await user.click(within(learn).getByRole("radio", { name: "Français" }));
		expect(
			screen.getByText(
				"You will see people who speak Français and are learning Español.",
			),
		).toBeInTheDocument();

		await user.click(within(learn).getByRole("radio", { name: "Español" }));
		expect(
			screen.getByText("Pick two different languages to find a swap."),
		).toBeInTheDocument();
		await user.click(within(learn).getByRole("radio", { name: "English" }));

		const name = screen.getByRole("textbox", { name: "Display name" });
		await user.clear(name);
		await user.type(name, "Lu");
		await user.clear(screen.getByRole("textbox", { name: "Bio" }));

		await user.click(screen.getByRole("button", { name: "Save profile" }));

		expect(await screen.findByText("Profile saved")).toBeInTheDocument();

		const patch = requests.find(
			(r) => r.method === "PATCH" && r.url.endsWith("/api/me/profile"),
		);
		expect(await patch?.json()).toEqual({
			displayName: "Lu",
			username: "lucia",
			bio: null,
			nativeLanguage: "Español",
			learningLanguage: "English",
			timezone: profiles.requester.timezone,
		});

		// The header and the rest of the app see the saved Profile.
		expect(await screen.findByText("Lu")).toBeInTheDocument();
	});

	it("shows the API's validation errors next to the right fields", async () => {
		server.use(
			http.patch("/api/me/profile", ({ response }) =>
				response(400).json({
					message: "Validation failed.",
					errors: {
						formErrors: [],
						fieldErrors: {
							username: [
								"Username may contain only lowercase letters, numbers, and underscores",
							],
							bio: ["Too big: expected string to have <=500 characters"],
						},
					},
				}),
			),
		);
		const { user } = renderApp({ route: "/profile", as: "requester" });

		const username = await screen.findByRole("textbox", { name: "Username" });
		await user.clear(username);
		await user.type(username, "lucía!");
		await user.click(screen.getByRole("button", { name: "Save profile" }));

		await waitFor(() =>
			expect(username).toHaveAttribute("aria-invalid", "true"),
		);
		expect(username).toHaveAccessibleDescription(
			"Username may contain only lowercase letters, numbers, and underscores",
		);
		expect(
			screen.getByRole("textbox", { name: "Bio" }),
		).toHaveAccessibleDescription(
			"Too big: expected string to have <=500 characters",
		);
		expect(
			screen.getByRole("textbox", { name: "Display name" }),
		).not.toHaveAttribute("aria-invalid");
		expect(screen.queryByText("Profile saved")).not.toBeInTheDocument();
	});

	it("shows a taken username next to the Username field", async () => {
		server.use(
			http.patch("/api/me/profile", ({ response }) =>
				response(409).json({ message: "Username is already in use." }),
			),
		);
		const { user } = renderApp({ route: "/profile", as: "requester" });

		await user.click(
			await screen.findByRole("button", { name: "Save profile" }),
		);

		expect(
			await screen.findByRole("textbox", {
				name: "Username",
				description: "Username is already in use.",
			}),
		).toHaveAttribute("aria-invalid", "true");
	});

	it("picks a time zone by searching every IANA zone", async () => {
		const { user, requests } = renderApp({ route: "/profile", as: "owner" });

		const timeZone = await screen.findByRole("combobox", { name: "Time zone" });
		expect(timeZone).toHaveTextContent("Asia/Tokyo · UTC+9");

		await user.click(timeZone);
		await user.type(
			await screen.findByPlaceholderText("Search time zones"),
			"singa",
		);
		await user.click(
			await screen.findByRole("option", {
				name: "Asia/Singapore · UTC+8",
			}),
		);
		expect(timeZone).toHaveTextContent("Asia/Singapore · UTC+8");

		await user.click(screen.getByRole("button", { name: "Save profile" }));
		await screen.findByText("Profile saved");

		const patch = requests.find((r) => r.method === "PATCH");
		expect(await patch?.json()).toMatchObject({
			timezone: "Asia/Singapore",
		});
		const header = screen.getByRole("banner");
		expect(
			await within(header).findByText("Singapore · UTC+8"),
		).toBeInTheDocument();
	});

	it("prefills the browser's time zone when the Profile has none, and saving it removes the nudge", async () => {
		// Sam ("other") has no Profile time zone; tests run in Africa/Nairobi.
		const { user, requests } = renderApp({ route: "/profile", as: "other" });

		expect(
			await screen.findByRole("combobox", { name: "Time zone" }),
		).toHaveTextContent("Africa/Nairobi · UTC+3");
		const header = screen.getByRole("banner");
		expect(
			within(header).getByRole("link", { name: /set your time zone/i }),
		).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Save profile" }));
		await screen.findByText("Profile saved");

		const patch = requests.find((r) => r.method === "PATCH");
		expect(await patch?.json()).toMatchObject({ timezone: "Africa/Nairobi" });
		await waitFor(() =>
			expect(
				within(header).queryByRole("link", { name: /set your time zone/i }),
			).not.toBeInTheDocument(),
		);
		expect(within(header).getByText("Nairobi · UTC+3")).toBeInTheDocument();
	});

	it("overrides light or dark mode on this device, applied at once and kept after a reload", async () => {
		setSystemColorScheme("dark");
		const first = renderApp({ route: "/profile", as: "owner" });

		const theme = await screen.findByRole("radiogroup", { name: "Theme" });
		expect(within(theme).getByRole("radio", { name: "System" })).toBeChecked();
		expect(document.documentElement).toHaveClass("dark");

		await first.user.click(within(theme).getByRole("radio", { name: "Light" }));
		expect(document.documentElement).not.toHaveClass("dark");

		// The override wins over the system setting.
		setSystemColorScheme("light");
		setSystemColorScheme("dark");
		expect(document.documentElement).not.toHaveClass("dark");

		await first.user.click(within(theme).getByRole("radio", { name: "Dark" }));
		expect(document.documentElement).toHaveClass("dark");
		first.unmount();
		document.documentElement.className = "";

		const { user } = renderApp({ route: "/profile", as: "owner" });
		const reloaded = await screen.findByRole("radiogroup", { name: "Theme" });
		expect(within(reloaded).getByRole("radio", { name: "Dark" })).toBeChecked();
		expect(document.documentElement).toHaveClass("dark");

		await user.click(within(reloaded).getByRole("radio", { name: "System" }));
		setSystemColorScheme("light");
		expect(document.documentElement).not.toHaveClass("dark");
	});
});
