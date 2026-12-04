import { expect, openUpcoming, signInAs, test } from "./support/demo.js";

// Sessions → Upcoming for each Persona, as the Demo Baseline sets it up.

test("the owner sees the Bookings they host and their open Sessions", async ({
	page,
}) => {
	await signInAs(page, "owner");
	const upcoming = await openUpcoming(page);

	const items = upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem");
	await expect(items).toHaveCount(4);

	// Soonest first.
	await expect(items.nth(0)).toContainText(
		"Japanese Conversation for Beginners",
	);
	await expect(items.nth(0)).toContainText("Open · 0 requests");
	await expect(items.nth(1)).toContainText(
		"Choose a Language Practice Partner",
	);
	await expect(items.nth(1)).toContainText("Open · 2 requests");

	const booking = items.nth(2);
	await expect(booking).toContainText(
		"Booked Japanese Conversation with Demo Requester",
	);
	await expect(booking).toContainText("you host");
	await expect(
		booking.getByRole("button", { name: "Cancel Session" }),
	).toBeVisible();
	await expect(
		booking.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", "https://example.test/meet/demo-booked");

	// A Booking the owner hasn't added a Meeting Link to yet (ADR-0009).
	const withoutLink = items.nth(3);
	await expect(withoutLink).toContainText(
		"Japanese Reading Practice with Demo Observer",
	);
	await expect(withoutLink).toContainText("No meeting link yet");
	await expect(
		withoutLink.getByRole("link", { name: "Meeting link" }),
	).toHaveCount(0);
});

test("the requester sees the Booking they joined and their open Session", async ({
	page,
}) => {
	await signInAs(page, "requester");
	const upcoming = await openUpcoming(page);

	const items = upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem");
	await expect(items).toHaveCount(2);

	const booking = items.nth(0);
	await expect(booking).toContainText(
		"Booked Japanese Conversation with Demo Owner",
	);
	await expect(booking).not.toContainText("you host");
	await expect(
		booking.getByRole("button", { name: "Cancel Booking" }),
	).toBeVisible();
	await expect(
		booking.getByRole("link", { name: "Meeting link" }),
	).toHaveAttribute("href", "https://example.test/meet/demo-booked");

	await expect(items.nth(1)).toContainText("English Conversation Exchange");
	await expect(items.nth(1)).toContainText("Open · 1 request");
});

test("the other Persona waits for the Meeting Link of the Booking they joined", async ({
	page,
}) => {
	await signInAs(page, "other");
	const upcoming = await openUpcoming(page);

	const items = upcoming
		.getByRole("list", { name: "Upcoming" })
		.getByRole("listitem");
	await expect(items).toHaveCount(1);

	const booking = items.nth(0);
	await expect(booking).toContainText(
		"Japanese Reading Practice with Demo Owner",
	);
	await expect(booking).toContainText(
		"Waiting for the Owner to add the meeting link",
	);
	await expect(
		booking.getByRole("button", { name: "Cancel Booking" }),
	).toBeVisible();
});
