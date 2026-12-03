import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { availabilities } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";
import { deleteOwnAvailability } from "../helpers/availability.js";

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
let ownerUserId: string;

const createdAvailabilityIds: string[] = [];

const validBody = {
	targetLanguage: "Japanese",
	helpLanguage: "English",
	meetingLink: "https://example.test/meet/availability",
	description: "Relaxed Japanese practice in the evening.",
	windows: [
		{ weekday: 1, startTime: "18:00", endTime: "21:00" },
		{ weekday: 3, startTime: "19:30", endTime: "22:15" },
	],
};

/** Replaces the caller's Availability with a new one. */
async function createAvailability(
	token: string,
	body: Record<string, unknown> = validBody,
) {
	await deleteOwnAvailability(token);

	return postAvailability(token, body);
}

async function postAvailability(
	token: string,
	body: Record<string, unknown> = validBody,
) {
	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send(body);

	if (typeof response.body.availabilityId === "string") {
		createdAvailabilityIds.push(response.body.availabilityId);
	}

	return response;
}

async function setTimezone(token: string, timezone: string | null) {
	const response = await request(app)
		.patch("/api/me/profile")
		.set("Authorization", `Bearer ${token}`)
		.send({ timezone });

	if (response.status !== 200) {
		throw new Error("Could not change the profile time zone.");
	}
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);

	const profile = await request(app)
		.get("/api/me/profile")
		.set("Authorization", `Bearer ${ownerToken}`);

	ownerUserId = profile.body.userId;
});

afterAll(async () => {
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(availabilities)
			.where(inArray(availabilities.id, createdAvailabilityIds));
	}
});

describe("POST /api/availabilities", () => {
	it("creates an Availability the Owner can read back with defaults", async () => {
		const created = await createAvailability(ownerToken);

		expect(created.status).toBe(201);
		expect(created.body).toEqual({ availabilityId: expect.any(String) });

		const response = await request(app)
			.get(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			availabilityId: created.body.availabilityId,
			ownerId: ownerUserId,
			owner: expect.objectContaining({ userId: ownerUserId }),
			timezone: "America/New_York",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/availability",
			description: "Relaxed Japanese practice in the evening.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 12,
			windows: [
				{ weekday: 1, startTime: "18:00", endTime: "21:00" },
				{ weekday: 3, startTime: "19:30", endTime: "22:15" },
			],
			createdAt: expect.any(String),
			updatedAt: expect.any(String),
		});
	});

	it("refuses a second Availability while the Owner has one, and allows one after deleting it", async () => {
		const first = await createAvailability(ownerToken);

		const second = await postAvailability(ownerToken);

		expect(second.status).toBe(409);
		expect(second.body).toEqual({
			message:
				"You already have an Availability. Edit it or delete it instead.",
		});

		await request(app)
			.delete(`/api/availabilities/${first.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.expect(204);

		const afterDelete = await postAvailability(ownerToken);

		expect(afterDelete.status).toBe(201);
	});

	it("refuses one of two simultaneous first Availabilities with 409", async () => {
		await deleteOwnAvailability(requesterToken);

		const responses = await Promise.all([
			postAvailability(requesterToken),
			postAvailability(requesterToken),
		]);

		expect(responses.map((response) => response.status).sort()).toEqual([
			201, 409,
		]);
		expect(responses.find((response) => response.status === 409)?.body).toEqual(
			{
				message:
					"You already have an Availability. Edit it or delete it instead.",
			},
		);
	});

	it("is enforced by the database, which rejects a second live Availability", async () => {
		const created = await createAvailability(ownerToken);

		const insertSecond = db.insert(availabilities).values({
			ownerId: ownerUserId,
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: validBody.meetingLink,
			description: validBody.description,
		});

		await expect(insertSecond).rejects.toMatchObject({
			cause: { code: "23505" },
		});

		await request(app)
			.delete(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.expect(204);

		const [allowed] = await db
			.insert(availabilities)
			.values({
				ownerId: ownerUserId,
				targetLanguage: "Japanese",
				helpLanguage: "English",
				meetingLink: validBody.meetingLink,
				description: validBody.description,
			})
			.returning({ id: availabilities.id });

		createdAvailabilityIds.push(allowed!.id);
	});

	it("refuses an Owner whose Profile has no time zone", async () => {
		await setTimezone(otherToken, null);

		try {
			const response = await createAvailability(otherToken);

			expect(response.status).toBe(409);
			expect(response.body).toEqual({
				message:
					"Set a time zone on your profile before creating an Availability.",
			});
		} finally {
			await setTimezone(otherToken, "Europe/Madrid");
		}
	});
});

function window(startTime: string, endTime: string, weekday = 1) {
	return { weekday, startTime, endTime };
}

describe("PATCH /api/availabilities/:availabilityId", () => {
	it("lets the Owner change fields and replace every window", async () => {
		const created = await createAvailability(ownerToken);

		const response = await request(app)
			.patch(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({
				description: "Now on weekends only.",
				allowedDurations: [45],
				minimumNoticeHours: 24,
				windows: [window("09:00", "11:30", 6)],
			});

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			availabilityId: created.body.availabilityId,
			targetLanguage: "Japanese",
			description: "Now on weekends only.",
			allowedDurations: [45],
			minimumNoticeHours: 24,
			meetingLink: validBody.meetingLink,
			windows: [{ weekday: 6, startTime: "09:00", endTime: "11:30" }],
		});

		const reread = await request(app)
			.get(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(reread.body).toEqual(response.body);
	});

	it("keeps the windows when they are not part of the change", async () => {
		const created = await createAvailability(ownerToken);

		const response = await request(app)
			.patch(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`)
			.send({ helpLanguage: "Spanish" });

		expect(response.status).toBe(200);
		expect(response.body.helpLanguage).toBe("Spanish");
		expect(response.body.windows).toHaveLength(2);
	});

	it("rejects invalid or empty changes with 400", async () => {
		const created = await createAvailability(ownerToken);

		for (const body of [
			{},
			{ windows: [] },
			{ windows: [window("18:00", "20:00"), window("19:00", "21:00")] },
			{ allowedDurations: [20] },
			{ ownerId: ownerUserId },
		]) {
			const response = await request(app)
				.patch(`/api/availabilities/${created.body.availabilityId}`)
				.set("Authorization", `Bearer ${ownerToken}`)
				.send(body);

			expect(response.status).toBe(400);
		}
	});

	it("refuses anyone but the Owner with 403", async () => {
		const created = await createAvailability(ownerToken);

		const response = await request(app)
			.patch(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${requesterToken}`)
			.send({ description: "Hijacked." });

		expect(response.status).toBe(403);
		expect(response.body).toEqual({
			message: "Only the owner can update this Availability.",
		});
	});
});

describe("DELETE /api/availabilities/:availabilityId", () => {
	it("refuses anyone but the Owner with 403", async () => {
		const created = await createAvailability(ownerToken);

		const response = await request(app)
			.delete(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${otherToken}`);

		expect(response.status).toBe(403);
		expect(response.body).toEqual({
			message: "Only the owner can delete this Availability.",
		});
	});

	it("soft-deletes so the Availability is gone from reads and further changes", async () => {
		const created = await createAvailability(ownerToken);
		const path = `/api/availabilities/${created.body.availabilityId}`;

		const response = await request(app)
			.delete(path)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(response.status).toBe(204);

		const [read, patch, deleteAgain] = await Promise.all([
			request(app).get(path).set("Authorization", `Bearer ${ownerToken}`),
			request(app)
				.patch(path)
				.set("Authorization", `Bearer ${ownerToken}`)
				.send({ description: "Too late." }),
			request(app).delete(path).set("Authorization", `Bearer ${ownerToken}`),
		]);

		expect([read.status, patch.status, deleteAgain.status]).toEqual([
			404, 404, 404,
		]);
		expect(read.body).toEqual({ message: "Availability not found." });

		const [stored] = await db
			.select({ deletedAt: availabilities.deletedAt })
			.from(availabilities)
			.where(eq(availabilities.id, created.body.availabilityId));

		expect(stored?.deletedAt).toBeInstanceOf(Date);
	});
});

async function browse(token: string, query: Record<string, string | number>) {
	return request(app)
		.get("/api/availabilities")
		.query(query)
		.set("Authorization", `Bearer ${token}`);
}

describe("GET /api/availabilities", () => {
	it("filters by language pair, hides Meeting Links, and leaves out deleted and own Availabilities", async () => {
		const esperantoBasque = {
			...validBody,
			targetLanguage: "Esperanto",
			helpLanguage: "Basque",
		};
		const deleted = await createAvailability(otherToken, esperantoBasque);

		await request(app)
			.delete(`/api/availabilities/${deleted.body.availabilityId}`)
			.set("Authorization", `Bearer ${otherToken}`)
			.expect(204);

		const otherPair = await createAvailability(otherToken, {
			...esperantoBasque,
			helpLanguage: "Welsh",
		});
		const kept = await createAvailability(ownerToken, esperantoBasque);
		const ownByRequester = await createAvailability(
			requesterToken,
			esperantoBasque,
		);

		const response = await browse(requesterToken, {
			targetLanguage: "esperanto",
			helpLanguage: "Basque",
		});

		expect(response.status).toBe(200);
		expect(response.body.nextCursor).toBeNull();
		expect(
			response.body.items.map(
				(item: { availabilityId: string }) => item.availabilityId,
			),
		).toEqual([kept.body.availabilityId]);
		expect(response.body.items[0]).not.toHaveProperty("meetingLink");
		expect(response.body.items[0]).toMatchObject({
			ownerId: ownerUserId,
			timezone: "America/New_York",
			windows: validBody.windows,
		});

		const ownerView = await browse(ownerToken, {
			targetLanguage: "Esperanto",
			helpLanguage: "Basque",
		});

		expect(
			ownerView.body.items.map(
				(item: { availabilityId: string }) => item.availabilityId,
			),
		).toEqual([ownByRequester.body.availabilityId]);

		const byTargetOnly = await browse(requesterToken, {
			targetLanguage: "Esperanto",
		});

		expect(
			byTargetOnly.body.items.map(
				(item: { availabilityId: string }) => item.availabilityId,
			),
		).toEqual([kept.body.availabilityId, otherPair.body.availabilityId]);
	});

	it("paginates by cursor without duplicates", async () => {
		for (const token of [otherToken, ownerToken]) {
			await createAvailability(token, {
				...validBody,
				targetLanguage: "Icelandic",
			});
		}

		const firstPage = await browse(requesterToken, {
			targetLanguage: "Icelandic",
			limit: 1,
		});

		expect(firstPage.status).toBe(200);
		expect(firstPage.body.items).toHaveLength(1);
		expect(firstPage.body.nextCursor).toEqual(expect.any(String));

		const secondPage = await browse(requesterToken, {
			targetLanguage: "Icelandic",
			limit: 1,
			cursor: firstPage.body.nextCursor,
		});

		expect(secondPage.status).toBe(200);
		expect(secondPage.body.items).toHaveLength(1);
		expect(secondPage.body.nextCursor).toBeNull();

		const ids = [...firstPage.body.items, ...secondPage.body.items].map(
			(item: { availabilityId: string }) => item.availabilityId,
		);

		expect(new Set(ids).size).toBe(2);
	});

	it("rejects unknown query parameters with 400", async () => {
		const response = await browse(requesterToken, { owner: "me" });

		expect(response.status).toBe(400);
	});
});

describe("GET /api/availabilities/:availabilityId for others", () => {
	it("hides the Meeting Link from anyone but the Owner", async () => {
		const created = await createAvailability(ownerToken);

		const response = await request(app)
			.get(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${requesterToken}`);

		expect(response.status).toBe(200);
		expect(response.body.availabilityId).toBe(created.body.availabilityId);
		expect(response.body).not.toHaveProperty("meetingLink");
	});

	it("returns 404 for an unknown Availability and 400 for a malformed id", async () => {
		const [unknown, malformed] = await Promise.all([
			request(app)
				.get("/api/availabilities/00000000-0000-4000-8000-000000000000")
				.set("Authorization", `Bearer ${requesterToken}`),
			request(app)
				.get("/api/availabilities/not-a-uuid")
				.set("Authorization", `Bearer ${requesterToken}`),
		]);

		expect(unknown.status).toBe(404);
		expect(malformed.status).toBe(400);
	});
});

describe("GET /api/me/availabilities", () => {
	it("lists only the caller's live Availability, with its Meeting Link", async () => {
		const deleted = await createAvailability(otherToken);

		await request(app)
			.delete(`/api/availabilities/${deleted.body.availabilityId}`)
			.set("Authorization", `Bearer ${otherToken}`)
			.expect(204);

		const live = await createAvailability(otherToken);
		await createAvailability(requesterToken);

		const response = await request(app)
			.get("/api/me/availabilities")
			.set("Authorization", `Bearer ${otherToken}`);

		expect(response.status).toBe(200);
		expect(response.body.nextCursor).toBeNull();
		expect(response.body.items).toHaveLength(1);
		expect(response.body.items[0]).toMatchObject({
			availabilityId: live.body.availabilityId,
			meetingLink: validBody.meetingLink,
			timezone: "Europe/Madrid",
		});
	});
});

describe("POST /api/availabilities validation", () => {
	it.each([
		["an off-grid window start", { windows: [window("18:10", "20:00")] }],
		["an off-grid window end", { windows: [window("18:00", "20:05")] }],
		[
			"a window that starts at its end",
			{ windows: [window("18:00", "18:00")] },
		],
		[
			"a window that ends before it starts",
			{ windows: [window("20:00", "18:00")] },
		],
		["a window crossing midnight", { windows: [window("23:00", "01:00")] }],
		["a time past the end of the day", { windows: [window("23:00", "24:15")] }],
		["a malformed time", { windows: [window("6pm", "20:00")] }],
		["a weekday out of range", { windows: [window("18:00", "20:00", 8)] }],
		[
			"clashing windows",
			{ windows: [window("18:00", "20:00"), window("19:45", "21:00")] },
		],
		["no windows", { windows: [] }],
		["missing windows", { windows: undefined }],
		["an unsupported duration", { allowedDurations: [30, 120] }],
		["no durations", { allowedDurations: [] }],
		["repeated durations", { allowedDurations: [30, 30] }],
		["negative notice", { minimumNoticeHours: -1 }],
		["notice over a week", { minimumNoticeHours: 169 }],
		["fractional notice", { minimumNoticeHours: 1.5 }],
	])("rejects %s with 400", async (_case, override) => {
		const response = await createAvailability(ownerToken, {
			...validBody,
			...override,
		});

		expect(response.status).toBe(400);
		expect(response.body.message).toBe("Validation failed.");
	});

	it("accepts touching windows, a window ending at midnight and custom settings", async () => {
		const created = await createAvailability(ownerToken, {
			...validBody,
			allowedDurations: [90, 45],
			minimumNoticeHours: 0,
			windows: [
				window("18:00", "20:00", 7),
				window("20:00", "24:00", 7),
				window("00:00", "01:00", 1),
			],
		});

		expect(created.status).toBe(201);

		const response = await request(app)
			.get(`/api/availabilities/${created.body.availabilityId}`)
			.set("Authorization", `Bearer ${ownerToken}`);

		expect(response.body).toMatchObject({
			allowedDurations: [45, 90],
			minimumNoticeHours: 0,
			windows: [
				{ weekday: 1, startTime: "00:00", endTime: "01:00" },
				{ weekday: 7, startTime: "18:00", endTime: "20:00" },
				{ weekday: 7, startTime: "20:00", endTime: "24:00" },
			],
		});
	});
});
