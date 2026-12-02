import { screen, within } from "@testing-library/react";

import { renderApp } from "@/test/render-app";

describe("Header time zone", () => {
	it("shows the Profile's time zone and its UTC offset", async () => {
		renderApp({ route: "/find", as: "requester" });

		const header = await screen.findByRole("banner");
		expect(await within(header).findByText("Lima · UTC−5")).toBeInTheDocument();
		expect(
			within(header).queryByRole("link", { name: /set your time zone/i }),
		).not.toBeInTheDocument();
	});

	it("falls back to the browser's zone and nudges to set one when the Profile has none", async () => {
		// Sam ("other") has no Profile time zone; tests run in Africa/Nairobi.
		const { user, currentPath } = renderApp({ route: "/find", as: "other" });

		const header = await screen.findByRole("banner");
		expect(
			await within(header).findByText("Nairobi · UTC+3"),
		).toBeInTheDocument();

		await user.click(
			within(header).getByRole("link", { name: /set your time zone/i }),
		);

		expect(
			await screen.findByRole("heading", { name: "Your profile" }),
		).toBeInTheDocument();
		expect(currentPath()).toBe("/profile");
	});
});
