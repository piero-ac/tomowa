import { describe, expect, it } from "vitest";

import {
	buildDemoBaseline,
	type DemoUserIds,
} from "../../../src/demo/demo-baseline.js";
import { isOpening } from "../../../src/openings/index.js";

const now = new Date("2026-08-11T12:00:00.000Z");
const userIds: DemoUserIds = {
	owner: "10000000-0000-4000-8000-000000000001",
	requester: "10000000-0000-4000-8000-000000000002",
	other: "10000000-0000-4000-8000-000000000003",
};

describe("buildDemoBaseline", () => {
	it("creates the expected number of deterministic records", () => {
		const firstBaseline = buildDemoBaseline(userIds, now);
		const secondBaseline = buildDemoBaseline(userIds, now);

		expect(firstBaseline).toEqual(secondBaseline);
		expect(firstBaseline.profiles).toHaveLength(3);
		expect(firstBaseline.sessions).toHaveLength(5);
		expect(firstBaseline.requests).toHaveLength(6);
		expect(
			new Set(firstBaseline.sessions.map((session) => session.id)).size,
		).toBe(5);
		expect(
			new Set(firstBaseline.requests.map((request) => request.id)).size,
		).toBe(6);
	});

	it("never repeats a Meeting Link and gives one only to booked Sessions", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const sessionsWithLinks = baseline.sessions.filter(
			(session) => session.meetingLink != null,
		);
		const links = sessionsWithLinks.map((session) => session.meetingLink);

		expect(links.length).toBeGreaterThan(0);
		expect(new Set(links).size).toBe(links.length);
		for (const session of sessionsWithLinks) {
			expect(session.status).toBe("booked");
		}
	});

	it("places every session safely in the future", () => {
		const baseline = buildDemoBaseline(userIds, now);

		for (const session of baseline.sessions) {
			expect(session.startsAt.getTime()).toBeGreaterThan(now.getTime());
		}
	});

	it("books the owner's Sessions with the requester and the other persona, one approved request each", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const bookedSessions = baseline.sessions.filter(
			(session) => session.status === "booked",
		);
		const approvedRequests = baseline.requests.filter(
			(request) => request.status === "approved",
		);

		expect(bookedSessions.map((session) => session.ownerId)).toEqual([
			userIds.owner,
			userIds.owner,
		]);
		expect(
			approvedRequests.map((request) => [
				request.sessionId,
				request.requesterId,
			]),
		).toEqual([
			[bookedSessions[0]?.id, userIds.requester],
			[bookedSessions[1]?.id, userIds.other],
		]);
	});

	it("creates an open session with two pending choices", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const approvalSession = baseline.sessions.find(
			(session) => session.title === "Choose a Language Practice Partner",
		);
		const pendingRequests = baseline.requests.filter(
			(request) =>
				request.sessionId === approvalSession?.id &&
				request.status === "pending",
		);

		expect(approvalSession?.status).toBe("open");
		expect(pendingRequests).toHaveLength(2);
		expect(pendingRequests.map((request) => request.requesterId)).toEqual([
			userIds.requester,
			userIds.other,
		]);
	});

	it("starts and sizes every session on quarter hours", () => {
		const baseline = buildDemoBaseline(userIds, now);

		for (const session of baseline.sessions) {
			expect(session.startsAt.getUTCMinutes() % 15).toBe(0);
			expect(session.startsAt.getUTCSeconds()).toBe(0);
			expect(session.durationMinutes % 15).toBe(0);
		}
	});

	it("gives the owner persona one Japanese Availability on New York evenings", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const ownerProfile = baseline.profiles.find(
			(profile) => profile.id === userIds.owner,
		);

		expect(ownerProfile?.timezone).toBe("America/New_York");
		const ownerAvailabilities = baseline.availabilities.filter(
			(availability) => availability.ownerId === userIds.owner,
		);
		expect(ownerAvailabilities).toEqual([
			expect.objectContaining({
				ownerId: userIds.owner,
				targetLanguage: "Japanese",
				helpLanguage: "English",
				allowedDurations: [30, 60],
				minimumNoticeHours: 12,
			}),
		]);

		const [availability] = ownerAvailabilities;
		const windows = baseline.availabilityWindows.filter(
			(window) => window.availabilityId === availability?.id,
		);

		expect(windows.length).toBeGreaterThan(0);

		for (const window of windows) {
			expect(window.weekday).toBeGreaterThanOrEqual(1);
			expect(window.weekday).toBeLessThanOrEqual(7);
			// Evening: between 17:00 and midnight, on quarter hours.
			expect(window.startMinute).toBeGreaterThanOrEqual(17 * 60);
			expect(window.endMinute).toBeLessThanOrEqual(24 * 60);
			expect(window.startMinute).toBeLessThan(window.endMinute);
			expect(window.startMinute % 15).toBe(0);
			expect(window.endMinute % 15).toBe(0);
		}
	});

	it("never overlaps a persona's Commitments", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const activeSessions = baseline.sessions.filter(
			(session) => session.status === "open" || session.status === "booked",
		);
		const partnerBySessionId = new Map(
			baseline.requests
				.filter((request) => request.status === "approved")
				.map((request) => [request.sessionId, request.requesterId]),
		);

		for (const personId of Object.values(userIds)) {
			const commitments = activeSessions
				.filter(
					(session) =>
						session.ownerId === personId ||
						partnerBySessionId.get(session.id ?? "") === personId,
				)
				.map((session) => {
					const start = session.startsAt.getTime();
					return { start, end: start + session.durationMinutes * 60_000 };
				});

			for (const [index, first] of commitments.entries()) {
				for (const second of commitments.slice(index + 1)) {
					const overlaps = first.start < second.end && second.start < first.end;
					expect(overlaps).toBe(false);
				}
			}
		}
	});

	// A weekday, a Friday evening in New York, a Saturday, and the day
	// before clocks go back.
	it.each([
		"2026-08-11T12:00:00.000Z",
		"2026-08-14T23:30:00.000Z",
		"2026-08-15T09:00:00.000Z",
		"2026-10-31T16:00:00.000Z",
	])(
		"adds one pending proposal from requester at an Opening of the owner's Availability (now %s)",
		(nowIso) => {
			const at = new Date(nowIso);
			const baseline = buildDemoBaseline(userIds, at);
			const availability = baseline.availabilities.find(
				(item) => item.ownerId === userIds.owner,
			);
			const owner = baseline.profiles.find(
				(profile) => profile.id === userIds.owner,
			);

			expect(baseline.proposals).toEqual([
				expect.objectContaining({
					availabilityId: availability?.id,
					requesterId: userIds.requester,
					status: "pending",
					sessionId: null,
				}),
			]);

			const [proposal] = baseline.proposals;
			const startsAt = proposal!.proposedStartsAt!;
			const durationMinutes = proposal!.proposedDurationMinutes!;
			const activeSessions = baseline.sessions.filter(
				(session) => session.status === "open" || session.status === "booked",
			);
			const partnerBySessionId = new Map(
				baseline.requests
					.filter((request) => request.status === "approved")
					.map((request) => [request.sessionId, request.requesterId]),
			);
			const commitmentsOf = (personId: string) =>
				activeSessions
					.filter(
						(session) =>
							session.ownerId === personId ||
							partnerBySessionId.get(session.id ?? "") === personId,
					)
					.map((session) => ({
						startsAt: session.startsAt,
						endsAt: session.endsAt,
					}));

			expect(
				isOpening(
					{
						windows: baseline.availabilityWindows.filter(
							(window) => window.availabilityId === availability?.id,
						),
						timezone: owner!.timezone,
						allowedDurations: availability!.allowedDurations!,
						minimumNoticeHours: availability!.minimumNoticeHours!,
						commitments: commitmentsOf(userIds.owner),
						now: at,
					},
					{ startsAt, durationMinutes },
				),
			).toBe(true);

			const endsAt = startsAt.getTime() + durationMinutes * 60_000;

			for (const commitment of commitmentsOf(userIds.requester)) {
				const overlaps =
					startsAt.getTime() < commitment.endsAt.getTime() &&
					commitment.startsAt.getTime() < endsAt;
				expect(overlaps).toBe(false);
			}
		},
	);

	it("gives the requester persona one Availability that matches the owner persona's languages", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const ownerProfile = baseline.profiles.find(
			(profile) => profile.id === userIds.owner,
		);
		const requesterAvailabilities = baseline.availabilities.filter(
			(availability) => availability.ownerId === userIds.requester,
		);

		expect(requesterAvailabilities).toHaveLength(1);

		const [availability] = requesterAvailabilities;
		expect(availability?.targetLanguage).toBe(ownerProfile?.learningLanguage);
		expect(availability?.helpLanguage).toBe(ownerProfile?.nativeLanguage);
		expect(
			baseline.availabilityWindows.some(
				(window) => window.availabilityId === availability?.id,
			),
		).toBe(true);
	});

	it("gives no persona more than one Availability", () => {
		const baseline = buildDemoBaseline(userIds, now);
		const owners = baseline.availabilities.map(
			(availability) => availability.ownerId,
		);

		expect(new Set(owners).size).toBe(owners.length);
	});
});
