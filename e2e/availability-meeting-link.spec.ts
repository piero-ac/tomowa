import {
	expect,
	openUpcoming,
	resetDemo,
	signInAs,
	test,
} from "./support/demo.js";
import type { Page } from "@playwright/test";

// An Availability has no Meeting Link, so a Booking made from it starts
// without one; the Owner adds that Booking's own link (ADR-0009).

test.beforeEach(resetDemo);
// Files that don't change data rely on the baseline from global setup.
test.afterAll(resetDemo);

const note = "Could we read a short story together?";
const link = "https://meet.example.test/e2e-from-availability";

/**
 * Signs in as the owner and returns their user id, read from the profile the
 * app loads. Find doesn't match the requester with the owner's languages, so
 * the requester opens the owner's page by its address.
 */
async function signInAsOwner(page: Page) {
	const profile = page.waitForResponse(
		(response) => response.url().endsWith("/api/me/profile") && response.ok(),
	);
	await signInAs(page, "owner");
	return (await (await profile).json()).userId as string;
}

async function proposeATimeToTheOwner(page: Page, ownerId: string) {
	await page.goto(`/owners/${ownerId}`);
	const propose = page.getByRole("region", { name: "Propose a time" });
	await propose.locator('[aria-label="Openings"] button').first().click();
	await propose.getByLabel(/Note to/).fill(note);
	await propose.getByRole("button", { name: "Send request" }).click();
	await expect(propose.getByRole("status")).toContainText("Request sent");
}

async function approveTheProposal(page: Page) {
	await page.getByRole("link", { name: "Sessions" }).first().click();
	await page.getByRole("tab", { name: "Requests" }).click();
	const proposal = page
		.getByRole("tabpanel", { name: "Requests" })
		.getByRole("listitem")
		.filter({ hasText: note });
	await proposal
		.getByRole("button", { name: "Approve Demo Requester's request" })
		.click();
	await page
		.getByRole("alertdialog")
		.getByRole("button", { name: "Approve" })
		.click();
	await expect(proposal).toHaveCount(0);
}

function bookingFromAvailability(upcoming: Page, origin: string) {
	return upcoming
		.getByRole("tabpanel", { name: "Upcoming" })
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem")
		.filter({ hasText: origin });
}

test("a Booking from an approved proposal starts without a Meeting Link until the Owner adds one", async ({
	page,
	browser,
}) => {
	const ownerId = await signInAsOwner(page);
	const requesterPage = await (await browser.newContext()).newPage();
	await signInAs(requesterPage, "requester");
	await proposeATimeToTheOwner(requesterPage, ownerId);

	await approveTheProposal(page);

	await openUpcoming(page);
	const hosted = bookingFromAvailability(page, "From your availability");
	await expect(hosted).toHaveCount(1);
	await expect(hosted).toContainText("No meeting link yet");
	await expect(hosted.getByRole("link", { name: "Meeting link" })).toHaveCount(
		0,
	);

	await hosted.getByRole("button", { name: "Add meeting link" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("Meeting link").fill(link);
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(
		hosted.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", link);

	await openUpcoming(requesterPage);
	const joined = bookingFromAvailability(
		requesterPage,
		"From Demo's availability",
	);
	await expect(
		joined.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", link);
});

test("the Availability editor has no Meeting Link field", async ({ page }) => {
	await signInAs(page, "owner");
	await page.getByRole("link", { name: "Availability" }).first().click();

	const details = page.getByRole("region", { name: "Session details" });
	await expect(details.getByLabel("What to expect")).toBeVisible();
	await expect(details.getByLabel("Meeting link")).toHaveCount(0);
});
