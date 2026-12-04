import {
	expect,
	openUpcoming,
	resetDemo,
	signInAs,
	test,
} from "./support/demo.js";
import type { Locator, Page } from "@playwright/test";

// Each Booking in Upcoming says who it's with and offers the right cancel
// action. The owner first approves the requester's proposal, so both a
// published Booking and one from the owner's Availability exist.

test.beforeEach(resetDemo);
// Files that don't change data rely on the baseline from global setup.
test.afterAll(resetDemo);

async function approveTheRequesterProposal(page: Page) {
	await page.getByRole("link", { name: "Sessions" }).first().click();
	await page.getByRole("tab", { name: "Requests" }).click();
	const proposal = page
		.getByRole("tabpanel", { name: "Requests" })
		.getByRole("listitem")
		.filter({ hasText: "proposed a time" });
	await proposal
		.getByRole("button", { name: "Approve Demo Requester's request" })
		.click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Approve" })
		.click();
	await expect(proposal).toHaveCount(0);
}

function bookingsIn(upcoming: Locator) {
	return upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem")
		.filter({ hasText: "Booked" });
}

test("each Booking shows who it's with and the right cancel action", async ({
	page,
	browser,
}) => {
	await signInAs(page, "owner");
	await approveTheRequesterProposal(page);

	const allHosted = bookingsIn(await openUpcoming(page));
	await expect(allHosted).toHaveCount(3);
	await expect(
		allHosted.filter({
			hasText: "Japanese Reading Practice with Demo Observer",
		}),
	).toHaveCount(1);
	const hosted = allHosted.filter({ hasText: "with Demo Requester" });
	await expect(hosted).toHaveCount(2);
	for (const booking of await hosted.all()) {
		await expect(booking).toContainText("with Demo Requester");
		await expect(booking).toContainText("you host");
		await expect(
			booking.getByRole("button", { name: "Cancel Session" }),
		).toBeVisible();
	}
	await expect(
		hosted.filter({ hasText: "From your availability" }),
	).toHaveCount(1);

	const requesterPage = await (await browser.newContext()).newPage();
	await signInAs(requesterPage, "requester");
	const joined = bookingsIn(await openUpcoming(requesterPage));
	await expect(joined).toHaveCount(2);
	for (const booking of await joined.all()) {
		await expect(booking).toContainText("with Demo Owner");
		await expect(booking).not.toContainText("you host");
		await expect(
			booking.getByRole("button", { name: "Cancel Booking" }),
		).toBeVisible();
	}

	const dialog = requesterPage.getByRole("alertdialog");

	// A published Session is Reopened.
	await joined
		.filter({ hasNotText: "From Demo's availability" })
		.getByRole("button", { name: "Cancel Booking" })
		.click();
	await expect(dialog).toContainText(
		"The session opens again so other people can request it.",
	);
	await dialog.getByRole("button", { name: "Keep booking" }).click();
	await expect(dialog).toHaveCount(0);

	// A Session from the owner's Availability is cancelled.
	await joined
		.filter({ hasText: "From Demo's availability" })
		.getByRole("button", { name: "Cancel Booking" })
		.click();
	await expect(dialog).toContainText("will be cancelled");
	await expect(dialog).toContainText(
		"That time becomes free again in Demo's availability",
	);
});
