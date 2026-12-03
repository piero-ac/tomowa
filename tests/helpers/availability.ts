import request from "supertest";

import { app } from "./app.js";

/**
 * Deletes the caller's live Availability, if they have one. An Owner has at
 * most one, so tests call this before creating another.
 */
export async function deleteOwnAvailability(token: string): Promise<void> {
	const response = await request(app)
		.get("/api/me/availabilities")
		.set("Authorization", `Bearer ${token}`);

	if (response.status !== 200) {
		throw new Error("Could not list the caller's Availabilities.");
	}

	for (const item of response.body.items as { availabilityId: string }[]) {
		await request(app)
			.delete(`/api/availabilities/${item.availabilityId}`)
			.set("Authorization", `Bearer ${token}`)
			.expect(204);
	}
}
