import { screen, within } from "@testing-library/react";

import { renderApp } from "@/test/render-app";
import { setSystemColorScheme } from "@/test/system-color-scheme";

describe("App shell", () => {
	it("moves between Find, Availability, Sessions and Profile from the nav", async () => {
		const { user, currentPath } = renderApp({ route: "/", as: "owner" });
		const nav = await screen.findByRole("navigation", { name: "Main" });

		expect(
			await screen.findByRole("heading", { name: "Find a practice partner" }),
		).toBeInTheDocument();
		expect(within(nav).getByRole("link", { name: "Find" })).toHaveAttribute(
			"aria-current",
			"page",
		);

		const destinations = [
			["Availability", "/availability", "Your availability"],
			["Sessions", "/sessions", "Sessions"],
			["Profile", "/profile", "Your profile"],
			["Find", "/find", "Find a practice partner"],
		] as const;

		for (const [label, path, heading] of destinations) {
			const link = within(nav).getByRole("link", { name: label });
			await user.click(link);

			expect(
				await screen.findByRole("heading", { name: heading }),
			).toBeInTheDocument();
			expect(currentPath()).toBe(path);
			expect(link).toHaveAttribute("aria-current", "page");
		}
	});

	it("follows the system's dark setting by default", async () => {
		setSystemColorScheme("dark");
		renderApp({ route: "/find", as: "owner" });

		await screen.findByRole("heading", { name: "Find a practice partner" });
		expect(document.documentElement).toHaveClass("dark");

		setSystemColorScheme("light");
		expect(document.documentElement).not.toHaveClass("dark");
	});
});
