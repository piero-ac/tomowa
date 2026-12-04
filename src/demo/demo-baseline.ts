import type {
	InsertAvailability,
	InsertAvailabilityWindow,
	InsertSession,
	InsertSessionRequest,
} from "../db/schema.js";
import { Temporal } from "temporal-polyfill";

import { sessionEndsAt } from "../lib/session-time.js";

export interface DemoUserIds {
	owner: string;
	requester: string;
	other: string;
}

export interface DemoProfileBaseline {
	id: string;
	displayName: string;
	username: string;
	bio: string;
	avatarKey: null;
	nativeLanguage: string;
	learningLanguage: string;
	timezone: string;
	updatedAt: Date;
}

export interface DemoBaseline {
	profiles: DemoProfileBaseline[];
	sessions: InsertSession[];
	availabilities: InsertAvailability[];
	availabilityWindows: InsertAvailabilityWindow[];
	requests: InsertSessionRequest[];
	/** Inserted after the Availabilities they point at. */
	proposals: InsertSessionRequest[];
}

const sessionIds = {
	open: "20000000-0000-4000-8000-000000000001",
	pendingRequests: "20000000-0000-4000-8000-000000000002",
	booked: "20000000-0000-4000-8000-000000000003",
	requesterOwned: "20000000-0000-4000-8000-000000000004",
	bookedWithoutLink: "20000000-0000-4000-8000-000000000005",
} as const;

const availabilityIds = {
	ownerJapanese: "50000000-0000-4000-8000-000000000001",
	requesterJapanese: "50000000-0000-4000-8000-000000000002",
} as const;

const requestIds = {
	pendingRequester: "30000000-0000-4000-8000-000000000001",
	pendingOther: "30000000-0000-4000-8000-000000000002",
	approvedRequester: "30000000-0000-4000-8000-000000000003",
	declinedOther: "30000000-0000-4000-8000-000000000004",
	requesterOwnedPending: "30000000-0000-4000-8000-000000000005",
	proposalRequester: "30000000-0000-4000-8000-000000000006",
	approvedOther: "30000000-0000-4000-8000-000000000007",
} as const;

const ownerTimezone = "America/New_York";
const availabilityWeekdays = [1, 2, 3, 4, 5];
const availabilityStartHour = 18;
const availabilityEndHour = 21;

function dateAtUtcHourAfterDays(now: Date, days: number, hour: number) {
	const date = new Date(now);

	date.setUTCDate(date.getUTCDate() + days);
	date.setUTCHours(hour, 0, 0, 0);

	return date;
}

/**
 * 19:00 in the owner's time zone on the first weekday at least two local days
 * after `now`: inside the Availability's evening windows, past its 12-hour
 * notice, and clear of every baseline Commitment (all earlier in the day).
 */
function ownerWeekdayEvening(now: Date) {
	let date = Temporal.Instant.fromEpochMilliseconds(now.getTime())
		.toZonedDateTimeISO(ownerTimezone)
		.toPlainDate()
		.add({ days: 2 });

	while (!availabilityWeekdays.includes(date.dayOfWeek)) {
		date = date.add({ days: 1 });
	}

	const evening = date
		.toPlainDateTime({ hour: 19 })
		.toZonedDateTime(ownerTimezone, { disambiguation: "earlier" });

	return new Date(evening.epochMilliseconds);
}

function dateBeforeHours(now: Date, hours: number) {
	return new Date(now.getTime() - hours * 60 * 60 * 1000);
}

export function buildDemoBaseline(
	userIds: DemoUserIds,
	now = new Date(),
): DemoBaseline {
	const createdAt = dateBeforeHours(now, 24);
	const respondedAt = dateBeforeHours(now, 12);

	return {
		profiles: [
			{
				id: userIds.owner,
				displayName: "Demo Owner",
				username: "tomowa_demo_owner",
				bio: "Hosting language-exchange sessions and practicing Japanese.",
				avatarKey: null,
				nativeLanguage: "English",
				learningLanguage: "Japanese",
				timezone: ownerTimezone,
				updatedAt: now,
			},
			{
				id: userIds.requester,
				displayName: "Demo Requester",
				username: "tomowa_demo_requester",
				bio: "Looking for English conversation partners.",
				avatarKey: null,
				nativeLanguage: "Japanese",
				learningLanguage: "English",
				timezone: "Asia/Tokyo",
				updatedAt: now,
			},
			{
				id: userIds.other,
				displayName: "Demo Observer",
				username: "tomowa_demo_observer",
				bio: "A third account for testing authorization and privacy.",
				avatarKey: null,
				nativeLanguage: "Spanish",
				learningLanguage: "Japanese",
				timezone: "Europe/Madrid",
				updatedAt: now,
			},
		],
		sessions: [
			{
				id: sessionIds.open,
				ownerId: userIds.owner,
				title: "Japanese Conversation for Beginners",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: dateAtUtcHourAfterDays(now, 2, 18),
				durationMinutes: 30,
				endsAt: sessionEndsAt(dateAtUtcHourAfterDays(now, 2, 18), 30),
				status: "open",
				meetingLink: null,
				imageKey: null,
				description:
					"An open session with no requests yet. Try requesting it as another user.",
				createdAt,
				updatedAt: now,
			},
			{
				id: sessionIds.pendingRequests,
				ownerId: userIds.owner,
				title: "Choose a Language Practice Partner",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: dateAtUtcHourAfterDays(now, 3, 19),
				durationMinutes: 45,
				endsAt: sessionEndsAt(dateAtUtcHourAfterDays(now, 3, 19), 45),
				status: "open",
				meetingLink: null,
				imageKey: null,
				description:
					"Two users have pending requests. Approving one declines the other.",
				createdAt,
				updatedAt: now,
			},
			{
				id: sessionIds.booked,
				ownerId: userIds.owner,
				title: "Booked Japanese Conversation",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: dateAtUtcHourAfterDays(now, 4, 17),
				durationMinutes: 60,
				endsAt: sessionEndsAt(dateAtUtcHourAfterDays(now, 4, 17), 60),
				status: "booked",
				meetingLink: "https://example.test/meet/demo-booked",
				imageKey: null,
				description:
					"A booked session for demonstrating meeting-link privacy and cancellation.",
				createdAt,
				updatedAt: now,
			},
			// Booked, but the Owner hasn't added its Meeting Link yet (ADR-0009).
			{
				id: sessionIds.bookedWithoutLink,
				ownerId: userIds.owner,
				title: "Japanese Reading Practice",
				targetLanguage: "Japanese",
				helpLanguage: "English",
				startsAt: dateAtUtcHourAfterDays(now, 5, 17),
				durationMinutes: 30,
				endsAt: sessionEndsAt(dateAtUtcHourAfterDays(now, 5, 17), 30),
				status: "booked",
				meetingLink: null,
				imageKey: null,
				description:
					"A booked session still waiting for the owner to add its meeting link.",
				createdAt,
				updatedAt: now,
			},
			{
				id: sessionIds.requesterOwned,
				ownerId: userIds.requester,
				title: "English Conversation Exchange",
				targetLanguage: "English",
				helpLanguage: "Japanese",
				startsAt: dateAtUtcHourAfterDays(now, 5, 20),
				durationMinutes: 30,
				endsAt: sessionEndsAt(dateAtUtcHourAfterDays(now, 5, 20), 30),
				status: "open",
				meetingLink: null,
				imageKey: null,
				description:
					"The requester persona also owns this session and can manage its pending request.",
				createdAt,
				updatedAt: now,
			},
		],
		requests: [
			{
				id: requestIds.pendingRequester,
				sessionId: sessionIds.pendingRequests,
				requesterId: userIds.requester,
				status: "pending",
				message: "I would love to practice English and help with Japanese.",
				createdAt,
				respondedAt: null,
				updatedAt: createdAt,
			},
			{
				id: requestIds.pendingOther,
				sessionId: sessionIds.pendingRequests,
				requesterId: userIds.other,
				status: "pending",
				message: "I can help with conversational Spanish too.",
				createdAt: dateBeforeHours(now, 20),
				respondedAt: null,
				updatedAt: dateBeforeHours(now, 20),
			},
			{
				id: requestIds.approvedRequester,
				sessionId: sessionIds.booked,
				requesterId: userIds.requester,
				status: "approved",
				message: "Looking forward to our conversation.",
				createdAt,
				respondedAt,
				updatedAt: respondedAt,
			},
			{
				id: requestIds.declinedOther,
				sessionId: sessionIds.booked,
				requesterId: userIds.other,
				status: "declined",
				message: "Happy to join if there is room.",
				createdAt: dateBeforeHours(now, 20),
				respondedAt,
				updatedAt: respondedAt,
			},
			{
				id: requestIds.approvedOther,
				sessionId: sessionIds.bookedWithoutLink,
				requesterId: userIds.other,
				status: "approved",
				message: "I'd like to practise reading aloud.",
				createdAt,
				respondedAt,
				updatedAt: respondedAt,
			},
			{
				id: requestIds.requesterOwnedPending,
				sessionId: sessionIds.requesterOwned,
				requesterId: userIds.other,
				status: "pending",
				message: "I would like to practice English together.",
				createdAt,
				respondedAt: null,
				updatedAt: createdAt,
			},
		],
		availabilities: [
			{
				id: availabilityIds.ownerJapanese,
				ownerId: userIds.owner,
				targetLanguage: "Japanese",
				helpLanguage: "English",
				description:
					"Weekly Japanese practice on weekday evenings. Propose a time that suits you.",
				allowedDurations: [30, 60],
				minimumNoticeHours: 12,
				createdAt,
				updatedAt: now,
				deletedAt: null,
			},
			// The requester's Availability matches the owner persona's
			// languages, so Find shows the requester to the owner.
			{
				id: availabilityIds.requesterJapanese,
				ownerId: userIds.requester,
				targetLanguage: "Japanese",
				helpLanguage: "English",
				description:
					"Short Japanese conversations before work, or longer ones on weekend afternoons, with help in English.",
				allowedDurations: [30, 45, 60],
				minimumNoticeHours: 12,
				createdAt,
				updatedAt: now,
				deletedAt: null,
			},
		],
		availabilityWindows: [
			// Evenings in the owner's time zone (America/New_York).
			...availabilityWeekdays.map((weekday) => ({
				availabilityId: availabilityIds.ownerJapanese,
				weekday,
				startMinute: availabilityStartHour * 60,
				endMinute: availabilityEndHour * 60,
			})),
			// Mornings and weekend afternoons in the requester's time zone (Asia/Tokyo).
			...[1, 3, 5].map((weekday) => ({
				availabilityId: availabilityIds.requesterJapanese,
				weekday,
				startMinute: 7 * 60,
				endMinute: 8 * 60 + 30,
			})),
			...[6, 7].map((weekday) => ({
				availabilityId: availabilityIds.requesterJapanese,
				weekday,
				startMinute: 14 * 60,
				endMinute: 18 * 60,
			})),
		],
		proposals: [
			{
				id: requestIds.proposalRequester,
				sessionId: null,
				availabilityId: availabilityIds.ownerJapanese,
				proposedStartsAt: ownerWeekdayEvening(now),
				proposedDurationMinutes: 30,
				requesterId: userIds.requester,
				status: "pending",
				message: "Could we practise Japanese one evening this week?",
				createdAt,
				respondedAt: null,
				updatedAt: createdAt,
			},
		],
	};
}
