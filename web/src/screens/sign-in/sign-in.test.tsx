import { screen } from "@testing-library/react";

import { http } from "@/test/msw/http";
import { server } from "@/test/msw/server";
import { renderApp } from "@/test/render-app";

describe("Persona sign-in", () => {
	it("signs in through the demo login endpoint and lands in Find", async () => {
		const { user, requests, currentPath } = renderApp({ route: "/" });

		await user.click(
			await screen.findByRole("button", { name: /sign in as owner/i }),
		);

		expect(
			await screen.findByRole("heading", { name: "Find a practice partner" }),
		).toBeInTheDocument();
		expect(currentPath()).toBe("/find");

		const login = requests.find((r) => r.url.endsWith("/api/demo/login"));
		expect(login?.method).toBe("POST");
		expect(await login?.json()).toEqual({ role: "owner" });
	});

	it("stays signed in after a reload", async () => {
		const first = renderApp({ route: "/sign-in" });
		await first.user.click(
			await screen.findByRole("button", { name: /sign in as requester/i }),
		);
		await screen.findByText("Lucía Flores");
		first.unmount();

		const { requests } = renderApp({ route: "/sessions" });

		expect(
			await screen.findByRole("heading", { name: "Sessions" }),
		).toBeInTheDocument();
		expect(await screen.findByText("Lucía Flores")).toBeInTheDocument();
		expect(requests.some((r) => r.url.endsWith("/api/demo/login"))).toBe(false);
	});

	it("signs out, then switches to another Persona", async () => {
		const { user, currentPath } = renderApp({ route: "/find", as: "owner" });
		expect(await screen.findByText("Akari Tanaka")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Sign out" }));

		const other = await screen.findByRole("button", {
			name: /sign in as other/i,
		});
		expect(currentPath()).toBe("/sign-in");

		await user.click(other);

		expect(await screen.findByText("Sam Lee")).toBeInTheDocument();
		expect(screen.queryByText("Akari Tanaka")).not.toBeInTheDocument();
	});

	it("stays signed out after signing out and reloading", async () => {
		const first = renderApp({ route: "/find", as: "owner" });
		await first.user.click(
			await screen.findByRole("button", { name: "Sign out" }),
		);
		await screen.findByRole("button", { name: /sign in as owner/i });
		first.unmount();

		const { currentPath } = renderApp({ route: "/find" });

		expect(
			await screen.findByRole("button", { name: /sign in as owner/i }),
		).toBeInTheDocument();
		expect(currentPath()).toBe("/sign-in");
	});

	it("returns to the Persona picker when the API answers 401, and forgets the token", async () => {
		server.use(
			http.get("/api/me/profile", ({ response }) =>
				response(401).json({ message: "Invalid or expired token." }),
			),
		);
		const first = renderApp({ route: "/sessions", as: "owner" });

		expect(
			await first.findByRole("button", { name: /sign in as owner/i }),
		).toBeInTheDocument();
		expect(first.currentPath()).toBe("/sign-in");
		first.unmount();

		const { currentPath } = renderApp({ route: "/sessions" });
		await screen.findByRole("button", { name: /sign in as owner/i });
		expect(currentPath()).toBe("/sign-in");
	});

	it("goes back to the screen it left after signing in again", async () => {
		const { user, currentPath } = renderApp({ route: "/availability" });

		await user.click(
			await screen.findByRole("button", { name: /sign in as owner/i }),
		);

		expect(
			await screen.findByRole("heading", { name: "Your availability" }),
		).toBeInTheDocument();
		expect(currentPath()).toBe("/availability");
	});

	it("shows the API's message when demo login fails", async () => {
		server.use(
			http.post("/api/demo/login", ({ response }) =>
				response(503).json({ message: "Demo access is disabled." }),
			),
		);
		const { user } = renderApp({ route: "/sign-in" });

		await user.click(
			await screen.findByRole("button", { name: /sign in as owner/i }),
		);

		expect(
			await screen.findByText("Demo access is disabled."),
		).toBeInTheDocument();
	});
});
