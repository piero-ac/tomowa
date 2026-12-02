import type { ApiSchemas } from "@/api/client";

import { profiles } from "./personas";

type OwnAvailability = ApiSchemas["AvailabilityWithMeetingLink"];

/**
 * The `owner` Persona's Availability as `GET /api/me/availabilities` returns
 * it (with its Meeting Link). Tests override fields with spreads.
 */
export const ownerAvailability: OwnAvailability = {
	availabilityId: "10000000-0000-4000-8000-000000000001",
	ownerId: profiles.owner.userId,
	owner: {
		userId: profiles.owner.userId,
		displayName: profiles.owner.displayName,
		username: profiles.owner.username,
		avatarKey: null,
		nativeLanguage: profiles.owner.nativeLanguage,
		learningLanguage: profiles.owner.learningLanguage,
	},
	timezone: "Asia/Tokyo",
	targetLanguage: "日本語",
	helpLanguage: "Español",
	description: "Relaxed conversation about daily life.",
	allowedDurations: [30, 60],
	minimumNoticeHours: 24,
	windows: [
		{ weekday: 1, startTime: "19:00", endTime: "21:00" },
		{ weekday: 3, startTime: "19:00", endTime: "21:00" },
		{ weekday: 6, startTime: "09:00", endTime: "11:30" },
	],
	createdAt: "2026-01-02T00:00:00.000Z",
	updatedAt: "2026-01-02T00:00:00.000Z",
	meetingLink: "https://meet.example.test/akari",
};

/**
 * A second Availability of the `owner` Persona, for screens with several
 * (English with help in 日本語, Sunday mornings).
 */
export const ownerSecondAvailability: OwnAvailability = {
	...ownerAvailability,
	availabilityId: "10000000-0000-4000-8000-000000000002",
	targetLanguage: "English",
	helpLanguage: "日本語",
	description: "Business English, slowly.",
	allowedDurations: [45],
	minimumNoticeHours: 48,
	windows: [{ weekday: 7, startTime: "08:00", endTime: "09:00" }],
	meetingLink: "https://meet.example.test/akari-english",
};
