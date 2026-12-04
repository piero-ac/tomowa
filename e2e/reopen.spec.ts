import {
	expect,
	openUpcoming,
	resetDemo,
	signInAs,
	test,
} from "./support/demo.js";
import type { Page } from "@playwright/test";

// Cancel Booking Reopens a published Session without its Meeting Link, so
// whoever is booked next waits for the Owner to add a new one (ADR-0009).

test.beforeEach(resetDemo);
// Files that don't change data rely on the baseline from global setup.
test.afterAll(resetDemo);

const title = "Booked Japanese Conversation";

async function theBooking(page: Page) {
	const upcoming = await openUpcoming(page);
	return upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem")
		.filter({ hasText: `${title} with` });
}

test("a Reopened Session's next Partner and its Owner see that the Meeting Link hasn't been added yet", async ({
	page,
	browser,
}) => {
	// The requester cancels their Booking with the owner; it has a link.
	await signInAs(page, "requester");
	const booking = await theBooking(page);
	await expect(booking.getByRole("link", { name: "Meeting link" })).toHaveCount(
		1,
	);
	await booking.getByRole("button", { name: "Cancel Booking" }).click();
	const cancelDialog = page.getByRole("alertdialog");
	await cancelDialog.getByRole("button", { name: "Cancel Booking" }).click();
	await expect(cancelDialog).toHaveCount(0);
	await expect(booking).toHaveCount(0);

	// The other Persona requests the Reopened Session.
	const otherPage = await (await browser.newContext()).newPage();
	await signInAs(otherPage, "other");
	await otherPage.getByRole("link", { name: "Find" }).first().click();
	await otherPage.getByRole("tab", { name: "Open sessions" }).click();
	const card = otherPage.getByRole("article", { name: title });
	await card.getByRole("button", { name: "Request this session" }).click();
	await expect(card.getByRole("status")).toContainText("Request sent");

	// The owner approves it.
	const ownerPage = await (await browser.newContext()).newPage();
	await signInAs(ownerPage, "owner");
	await ownerPage.getByRole("link", { name: "Sessions" }).first().click();
	await ownerPage.getByRole("tab", { name: "Requests" }).click();
	const joinRequest = ownerPage
		.getByRole("tabpanel", { name: "Requests" })
		.getByRole("listitem")
		.filter({ hasText: `asked to join ${title}` });
	await joinRequest
		.getByRole("button", { name: "Approve Demo Observer's request" })
		.click();
	await ownerPage
		.getByRole("alertdialog")
		.getByRole("button", { name: "Approve" })
		.click();
	await expect(joinRequest).toHaveCount(0);

	// Both see that the link hasn't been added yet.
	const hosted = await theBooking(ownerPage);
	await expect(hosted).toContainText("with Demo Observer");
	await expect(hosted).toContainText("No meeting link yet");
	await expect(hosted.getByRole("link", { name: "Meeting link" })).toHaveCount(
		0,
	);

	const joined = await theBooking(otherPage);
	await expect(joined).toContainText("with Demo Owner");
	await expect(joined).toContainText(
		"Waiting for the Owner to add the meeting link",
	);
	await expect(joined.getByRole("link", { name: "Meeting link" })).toHaveCount(
		0,
	);
});
