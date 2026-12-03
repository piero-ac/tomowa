import type { ApiSchemas } from "@/api/client";

type Owner = ApiSchemas["Owner"];
type AvailabilitySummary = ApiSchemas["AvailabilitySummary"];

/** A matching Availability summary, as `GET /api/owners` returns it. */
export function availabilitySummary(
	overrides: Partial<AvailabilitySummary> = {},
): AvailabilitySummary {
	return {
		availabilityId: crypto.randomUUID(),
		targetLanguage: "日本語",
		helpLanguage: "Español",
		weekdays: [1, 3],
		allowedDurations: [30, 60],
		minimumNoticeHours: 12,
		...overrides,
	};
}

/** A public Profile of an Owner, Haruto Mori in Tokyo unless overridden. */
export function publicProfile(
	overrides: Partial<ApiSchemas["PublicProfile"]> = {},
): ApiSchemas["PublicProfile"] {
	return {
		userId: crypto.randomUUID(),
		displayName: "Haruto Mori",
		username: "haruto",
		bio: "Preparing for a year abroad. Prefer short, regular sessions.",
		avatarKey: null,
		nativeLanguage: "日本語",
		learningLanguage: "Español",
		timezone: "Asia/Tokyo",
		...overrides,
	};
}

/** An Availability as other people see it (no Meeting Link), owned by `owner`. */
export function availability(
	owner: ApiSchemas["PublicProfile"],
	overrides: Partial<ApiSchemas["Availability"]> = {},
): ApiSchemas["Availability"] {
	return {
		availabilityId: crypto.randomUUID(),
		ownerId: owner.userId,
		owner: {
			userId: owner.userId,
			displayName: owner.displayName,
			username: owner.username,
			avatarKey: owner.avatarKey,
			nativeLanguage: owner.nativeLanguage,
			learningLanguage: owner.learningLanguage,
		},
		timezone: owner.timezone,
		targetLanguage: "日本語",
		helpLanguage: "Español",
		description: "Relaxed conversation practice.",
		allowedDurations: [30, 60],
		minimumNoticeHours: 12,
		windows: [{ weekday: 4, startTime: "20:00", endTime: "22:00" }],
		createdAt: "2026-11-01T00:00:00.000Z",
		updatedAt: "2026-11-01T00:00:00.000Z",
		...overrides,
	};
}

/** An entry of `GET /api/owners`: an Owner's public Profile and matching Availabilities. */
export function ownerEntry(
	profile: Partial<Owner["owner"]> = {},
	availabilities: AvailabilitySummary[] = [availabilitySummary()],
): Owner {
	return {
		owner: {
			userId: crypto.randomUUID(),
			displayName: "Haruto Mori",
			username: "haruto",
			bio: "Preparing for a year abroad. Prefer short, regular sessions.",
			avatarKey: null,
			nativeLanguage: "日本語",
			learningLanguage: "Español",
			timezone: "Asia/Tokyo",
			...profile,
		},
		availabilities,
	};
}
