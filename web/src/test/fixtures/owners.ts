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
