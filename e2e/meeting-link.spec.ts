import {
	expect,
	openUpcoming,
	resetDemo,
	signInAs,
	test,
} from "./support/demo.js";
import type { Locator, Page } from "@playwright/test";

// The Owner adds, changes or removes a Booking's Meeting Link from Upcoming
// (ADR-0009); the Partner sees it, or waits for it.

test.beforeEach(resetDemo);
// Files that don't change data rely on the baseline from global setup.
test.afterAll(resetDemo);

const newLink = "https://meet.example.test/e2e-japanese-conversation";

async function theBooking(page: Page) {
	const upcoming = await openUpcoming(page);
	return upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem")
		.filter({ hasText: "Booked Japanese Conversation" });
}

async function editMeetingLink(booking: Locator, page: Page) {
	await booking.getByRole("button", { name: /meeting link/i }).click();
	return page.getByRole("dialog");
}

test("the Owner adds and removes a Booking's Meeting Link, and the Partner sees it or waits for it", async ({
	page,
	browser,
}) => {
	const requesterPage = await (await browser.newContext()).newPage();
	await signInAs(requesterPage, "requester");
	await signInAs(page, "owner");

	// The baseline Booking has a link; the Owner removes it first.
	let hosted = await theBooking(page);
	let dialog = await editMeetingLink(hosted, page);
	await dialog.getByRole("button", { name: "Remove link" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(hosted).toContainText("No meeting link yet");

	// The Owner adds a new link.
	dialog = await editMeetingLink(hosted, page);
	await dialog.getByLabel("Meeting link").fill(newLink);
	await dialog.getByRole("button", { name: "Save" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(
		hosted.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", newLink);

	// The Partner sees it.
	let joined = await theBooking(requesterPage);
	await expect(
		joined.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", newLink);

	// The Owner removes it.
	hosted = await theBooking(page);
	dialog = await editMeetingLink(hosted, page);
	await expect(dialog.getByLabel("Meeting link")).toHaveValue(newLink);
	await dialog.getByRole("button", { name: "Remove link" }).click();
	await expect(dialog).toHaveCount(0);

	// The Partner waits for a new one.
	await requesterPage.reload();
	joined = await theBooking(requesterPage);
	await expect(joined).toContainText(
		"Waiting for the Owner to add the meeting link",
	);
	await expect(joined.getByRole("link", { name: "Meeting link" })).toHaveCount(
		0,
	);
});

test("the Owner can't reuse a Meeting Link from another Session", async ({
	page,
}) => {
	await signInAs(page, "owner");
	const readingPractice = async () =>
		(await openUpcoming(page))
			.getByRole("list", { name: "Upcoming" })
			.getByRole("listitem")
			.filter({ hasText: "Japanese Reading Practice" });

	const dialog = await editMeetingLink(await readingPractice(), page);
	// The baseline's other Booking already uses this link.
	await dialog
		.getByLabel("Meeting link")
		.fill("https://example.test/meet/demo-booked");
	await dialog.getByRole("button", { name: "Save" }).click();

	await expect(dialog).toContainText(
		"This meeting link was already used for another session.",
	);
	await page.keyboard.press("Escape");
	await expect(dialog).toHaveCount(0);

	await page.reload();
	const booking = await readingPractice();
	await expect(booking).toContainText("No meeting link yet");
	await expect(booking.getByRole("link", { name: "Meeting link" })).toHaveCount(
		0,
	);
});
