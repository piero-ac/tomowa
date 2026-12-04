import type { Page, Response } from "@playwright/test";

import { expect, openUpcoming, signInAs, test } from "./support/demo.js";

// Only a Session's Owner and its Partner see its Meeting Link (ADR-0009).
// `other` was declined on the baseline Booking between `owner` and
// `requester`, so it is in their request history, but its link must never
// reach them: not on screen, and not in any API response the app receives.

const bookingLink = "https://example.test/meet/demo-booked";

/** Every API response body the page receives, as text. */
function recordApiResponses(page: Page) {
	const bodies: Promise<string>[] = [];

	page.on("response", (response: Response) => {
		if (new URL(response.url()).pathname.startsWith("/api/")) {
			bodies.push(response.text().catch(() => ""));
		}
	});

	return async () => Promise.all(bodies);
}

async function expectNoBookingLinkOnScreen(page: Page) {
	await expect(page.locator(`a[href="${bookingLink}"]`)).toHaveCount(0);
	await expect(page.locator("body")).not.toContainText(bookingLink);
}

test("as other, the Booking between owner and requester shows no Meeting Link anywhere", async ({
	page,
}) => {
	const apiBodies = recordApiResponses(page);
	await signInAs(page, "other");

	// Find: People, the Owner page, and Open sessions.
	await page.getByRole("link", { name: "Find" }).first().click();
	await page.getByRole("tab", { name: "People" }).click();
	await page
		.getByRole("article", { name: "Demo Owner" })
		.getByRole("link", { name: "Show availability" })
		.click();
	await expect(page).toHaveURL(/\/owners\//);
	await expect(page.getByText("Demo Owner").first()).toBeVisible();
	await expectNoBookingLinkOnScreen(page);

	await page.getByRole("link", { name: "Find" }).first().click();
	await page.getByRole("tab", { name: "Open sessions" }).click();
	await expect(
		page.getByRole("article", { name: "Japanese Conversation for Beginners" }),
	).toBeVisible();
	await expectNoBookingLinkOnScreen(page);

	// Sessions: Upcoming holds only other's own Booking, still without a link.
	const upcoming = await openUpcoming(page);
	const items = upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem");
	await expect(items).toHaveCount(1);
	await expect(items.first()).toContainText(
		"Japanese Reading Practice with Demo Owner",
	);
	await expect(upcoming).not.toContainText("Booked Japanese Conversation");
	await expectNoBookingLinkOnScreen(page);

	await page.getByRole("tab", { name: "Requests" }).click();
	await expect(
		page.getByRole("heading", { name: "Sent by you" }),
	).toBeVisible();
	await expectNoBookingLinkOnScreen(page);

	const bodies = await apiBodies();
	expect(
		bodies.some((body) => body.includes("Booked Japanese Conversation")),
	).toBe(true);
	for (const body of bodies) {
		expect(body).not.toContain(bookingLink);
	}
});
