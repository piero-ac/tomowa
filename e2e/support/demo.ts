import { execFileSync } from "node:child_process";

import { expect, test, type Page } from "@playwright/test";

/** The demo Personas, as named on their sign-in buttons. */
const personaNames = {
	owner: "Owner",
	requester: "Requester",
	other: "Other",
} as const;

export type Persona = keyof typeof personaNames;

/**
 * Puts local Postgres back to the Demo Baseline. Global setup runs it once
 * before the suite; a file whose tests change data also runs it before each
 * test, so every test starts from the baseline:
 *
 *     test.beforeEach(resetDemo);
 */
export function resetDemo() {
	execFileSync("npm", ["run", "demo:reset:local", "--silent"], {
		stdio: ["ignore", "ignore", "inherit"],
	});
}

/** Signs in as a Persona through the sign-in screen and waits for the app. */
export async function signInAs(page: Page, persona: Persona) {
	await page.goto("/sign-in");
	await page
		.getByRole("button", { name: `Sign in as ${personaNames[persona]}` })
		.click();
	await expect(page).not.toHaveURL(/\/sign-in/);
}

/** Opens Sessions → Upcoming and returns the tab's panel. */
export async function openUpcoming(page: Page) {
	await page.getByRole("link", { name: "Sessions" }).first().click();
	await page.getByRole("tab", { name: "Upcoming" }).click();
	return page.getByRole("tabpanel", { name: "Upcoming" });
}

export { expect, test };
