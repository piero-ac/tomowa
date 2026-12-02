import { randomUUID } from "node:crypto";

import { inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";
import { db } from "../../src/db/index.js";
import { availabilities } from "../../src/db/schema.js";
import { getAccessToken } from "../helpers/auth.js";

let ownerToken: string;
let requesterToken: string;
let otherToken: string;
let ownerUserId: string;
let otherUserId: string;

const createdAvailabilityIds: string[] = [];

/** A language name no other test uses, so filters only see this test's data. */
function uniqueLanguage(name: string) {
	return `${name}-${randomUUID().slice(0, 8)}`;
}

async function createAvailability(
	token: string,
	overrides: Record<string, unknown>,
) {
	const response = await request(app)
		.post("/api/availabilities")
		.set("Authorization", `Bearer ${token}`)
		.send({
			targetLanguage: "Japanese",
			helpLanguage: "English",
			meetingLink: "https://example.test/meet/owners",
			description: "Owners listing test.",
			allowedDurations: [30, 60],
			minimumNoticeHours: 12,
			windows: [{ weekday: 1, startTime: "18:00", endTime: "21:00" }],
			...overrides,
		});

	expect(response.status).toBe(201);
	createdAvailabilityIds.push(response.body.availabilityId);

	return response.body.availabilityId as string;
}

function listOwners(token: string, query: Record<string, string | number>) {
	return request(app)
		.get("/api/owners")
		.query(query)
		.set("Authorization", `Bearer ${token}`);
}

async function userIdOf(token: string) {
	const response = await request(app)
		.get("/api/me/profile")
		.set("Authorization", `Bearer ${token}`);

	return response.body.userId as string;
}

beforeAll(async () => {
	[ownerToken, requesterToken, otherToken] = await Promise.all([
		getAccessToken("owner@example.test"),
		getAccessToken("requester@example.test"),
		getAccessToken("other@example.test"),
	]);
	[ownerUserId, otherUserId] = await Promise.all([
		userIdOf(ownerToken),
		userIdOf(otherToken),
	]);
});

afterAll(async () => {
	if (createdAvailabilityIds.length > 0) {
		await db
			.delete(availabilities)
			.where(inArray(availabilities.id, createdAvailabilityIds));
	}
});

describe("GET /api/owners", () => {
	it("returns one entry per Owner with a summary of each matching Availability", async () => {
		const target = uniqueLanguage("Japanese");
		const help = uniqueLanguage("Spanish");
		const evenings = await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
			allowedDurations: [30, 60],
			minimumNoticeHours: 12,
			windows: [
				{ weekday: 3, startTime: "18:00", endTime: "21:00" },
				{ weekday: 1, startTime: "18:00", endTime: "19:00" },
				{ weekday: 1, startTime: "20:00", endTime: "21:00" },
			],
		});
		const weekends = await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
			allowedDurations: [45, 90],
			minimumNoticeHours: 0,
			windows: [{ weekday: 6, startTime: "09:00", endTime: "12:00" }],
		});

		const response = await listOwners(requesterToken, {
			targetLanguage: target,
			helpLanguage: help,
		});

		expect(response.status).toBe(200);
		expect(response.body.nextCursor).toBeNull();
		expect(response.body.items).toHaveLength(1);

		const [entry] = response.body.items;
		expect(entry.owner.userId).toBe(ownerUserId);
		expect(Object.keys(entry.owner).sort()).toEqual([
			"avatarKey",
			"bio",
			"displayName",
			"learningLanguage",
			"nativeLanguage",
			"timezone",
			"userId",
			"username",
		]);
		expect(entry.availabilities).toEqual(
			expect.arrayContaining([
				{
					availabilityId: evenings,
					targetLanguage: target,
					helpLanguage: help,
					weekdays: [1, 3],
					allowedDurations: [30, 60],
					minimumNoticeHours: 12,
				},
				{
					availabilityId: weekends,
					targetLanguage: target,
					helpLanguage: help,
					weekdays: [6],
					allowedDurations: [45, 90],
					minimumNoticeHours: 0,
				},
			]),
		);
		expect(entry.availabilities).toHaveLength(2);
		expect(JSON.stringify(response.body)).not.toContain("meetingLink");
		expect(JSON.stringify(response.body)).not.toContain("example.test/meet");
	});

	it("pages by Owner, never splitting one across pages", async () => {
		const target = uniqueLanguage("Korean");
		const help = uniqueLanguage("English");
		for (let index = 0; index < 3; index += 1) {
			await createAvailability(ownerToken, {
				targetLanguage: target,
				helpLanguage: help,
			});
		}
		await createAvailability(otherToken, {
			targetLanguage: target,
			helpLanguage: help,
		});

		const first = await listOwners(requesterToken, {
			targetLanguage: target,
			helpLanguage: help,
			limit: 1,
		});
		expect(first.status).toBe(200);
		expect(first.body.items).toHaveLength(1);
		expect(first.body.nextCursor).toEqual(expect.any(String));

		const second = await listOwners(requesterToken, {
			targetLanguage: target,
			helpLanguage: help,
			limit: 1,
			cursor: first.body.nextCursor,
		});
		expect(second.status).toBe(200);
		expect(second.body.items).toHaveLength(1);
		expect(second.body.nextCursor).toBeNull();

		const entries = [...first.body.items, ...second.body.items] as {
			owner: { userId: string };
			availabilities: unknown[];
		}[];
		const countByOwner = Object.fromEntries(
			entries.map((entry) => [entry.owner.userId, entry.availabilities.length]),
		);
		expect(countByOwner).toEqual({ [ownerUserId]: 3, [otherUserId]: 1 });
	});

	it("leaves out the caller and deleted Availabilities", async () => {
		const target = uniqueLanguage("German");
		const help = uniqueLanguage("English");
		const kept = await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		const deleted = await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		const deletedResponse = await request(app)
			.delete(`/api/availabilities/${deleted}`)
			.set("Authorization", `Bearer ${ownerToken}`);
		expect(deletedResponse.status).toBe(204);
		const onlyDeleted = await createAvailability(otherToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		const onlyDeletedResponse = await request(app)
			.delete(`/api/availabilities/${onlyDeleted}`)
			.set("Authorization", `Bearer ${otherToken}`);
		expect(onlyDeletedResponse.status).toBe(204);

		const asRequester = await listOwners(requesterToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		expect(asRequester.status).toBe(200);
		expect(asRequester.body.items).toEqual([
			expect.objectContaining({
				owner: expect.objectContaining({ userId: ownerUserId }),
				availabilities: [expect.objectContaining({ availabilityId: kept })],
			}),
		]);

		const asOwner = await listOwners(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		expect(asOwner.status).toBe(200);
		expect(asOwner.body.items).toEqual([]);
	});

	it("filters by Target Language and Help Language, ignoring case", async () => {
		const target = uniqueLanguage("Italian");
		const help = uniqueLanguage("French");
		const matching = await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: help,
		});
		await createAvailability(ownerToken, {
			targetLanguage: target,
			helpLanguage: uniqueLanguage("Dutch"),
		});

		const response = await listOwners(requesterToken, {
			targetLanguage: target.toUpperCase(),
			helpLanguage: help.toLowerCase(),
		});
		expect(response.status).toBe(200);
		expect(response.body.items).toHaveLength(1);
		expect(
			response.body.items[0].availabilities.map(
				(item: { availabilityId: string }) => item.availabilityId,
			),
		).toEqual([matching]);

		const byTargetOnly = await listOwners(requesterToken, {
			targetLanguage: target,
		});
		expect(byTargetOnly.status).toBe(200);
		expect(byTargetOnly.body.items).toHaveLength(1);
		expect(byTargetOnly.body.items[0].availabilities).toHaveLength(2);
	});

	it("rejects unknown or invalid query parameters", async () => {
		const unknown = await listOwners(requesterToken, { language: "Japanese" });
		expect(unknown.status).toBe(400);

		const badLimit = await listOwners(requesterToken, { limit: 0 });
		expect(badLimit.status).toBe(400);

		const badCursor = await listOwners(requesterToken, { cursor: "nope" });
		expect(badCursor.status).toBe(400);
	});

	it("requires authentication", async () => {
		const response = await request(app).get("/api/owners");

		expect(response.status).toBe(401);
	});
});

function listOwnerAvailabilities(token: string | null, ownerId: string) {
	const call = request(app).get(`/api/owners/${ownerId}/availabilities`);

	return token ? call.set("Authorization", `Bearer ${token}`) : call;
}

describe("GET /api/owners/{ownerId}/availabilities", () => {
	it("returns the Owner's Profile and every live Availability without Meeting Links", async () => {
		const first = await createAvailability(otherToken, {
			targetLanguage: uniqueLanguage("Japanese"),
			helpLanguage: uniqueLanguage("Spanish"),
			windows: [{ weekday: 2, startTime: "08:00", endTime: "10:00" }],
		});
		const second = await createAvailability(otherToken, {
			targetLanguage: uniqueLanguage("Korean"),
			helpLanguage: uniqueLanguage("English"),
		});
		const deleted = await createAvailability(otherToken, {});
		const deletedResponse = await request(app)
			.delete(`/api/availabilities/${deleted}`)
			.set("Authorization", `Bearer ${otherToken}`);
		expect(deletedResponse.status).toBe(204);

		const response = await listOwnerAvailabilities(requesterToken, otherUserId);

		expect(response.status).toBe(200);
		expect(response.body.owner).toEqual(
			expect.objectContaining({ userId: otherUserId }),
		);
		expect(Object.keys(response.body.owner).sort()).toEqual([
			"avatarKey",
			"bio",
			"displayName",
			"learningLanguage",
			"nativeLanguage",
			"timezone",
			"userId",
			"username",
		]);
		const ids = response.body.availabilities.map(
			(item: { availabilityId: string }) => item.availabilityId,
		);
		expect(ids).toEqual(expect.arrayContaining([first, second]));
		expect(ids).not.toContain(deleted);
		expect(
			response.body.availabilities.every(
				(item: { ownerId: string }) => item.ownerId === otherUserId,
			),
		).toBe(true);
		expect(
			response.body.availabilities.find(
				(item: { availabilityId: string }) => item.availabilityId === first,
			),
		).toEqual(
			expect.objectContaining({
				windows: [{ weekday: 2, startTime: "08:00", endTime: "10:00" }],
				allowedDurations: [30, 60],
				minimumNoticeHours: 12,
				description: "Owners listing test.",
			}),
		);
		expect(JSON.stringify(response.body)).not.toContain("meetingLink");
		expect(JSON.stringify(response.body)).not.toContain("example.test/meet");
	});

	it("leaves out Meeting Links even for the Owner themself", async () => {
		await createAvailability(otherToken, {});

		const response = await listOwnerAvailabilities(otherToken, otherUserId);

		expect(response.status).toBe(200);
		expect(JSON.stringify(response.body)).not.toContain("meetingLink");
	});

	it("returns 404 for an unknown Owner and 400 for an invalid ID", async () => {
		const unknown = await listOwnerAvailabilities(requesterToken, randomUUID());
		expect(unknown.status).toBe(404);

		const invalid = await listOwnerAvailabilities(requesterToken, "nope");
		expect(invalid.status).toBe(400);
	});

	it("requires authentication", async () => {
		const response = await listOwnerAvailabilities(null, otherUserId);

		expect(response.status).toBe(401);
	});
});
