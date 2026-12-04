import { db } from "../db/index.js";
import {
	availabilities,
	profiles,
	sessionRequests,
	sessions,
} from "../db/schema.js";
import { and, eq, gt, isNull } from "drizzle-orm";
import { nextPage, type PageOrder } from "../lib/pagination.js";
import { partnerIdOfSession } from "../lib/partner-relation.js";
import type { PaginationInput } from "../types/pagination.js";

const newestFirst: PageOrder = {
	sortColumn: sessionRequests.createdAt,
	idColumn: sessionRequests.id,
	direction: "desc",
};

export async function getSessionRequests(
	sessionId: string,
	input: PaginationInput,
) {
	const page = nextPage(newestFirst, input);

	return db
		.select({
			request: sessionRequests,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(and(eq(sessionRequests.sessionId, sessionId), page.after))
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

/** Proposals within an Availability, with their Requesters, newest first. */
export async function getProposals(
	availabilityId: string,
	input: PaginationInput,
) {
	const page = nextPage(newestFirst, input);

	return db
		.select({
			request: sessionRequests,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(and(eq(sessionRequests.availabilityId, availabilityId), page.after))
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

export async function getUserSessionRequests(
	requesterId: string,
	input: PaginationInput,
) {
	const page = nextPage(newestFirst, input);

	return (
		db
			.select({
				request: sessionRequests,
				session: sessions,
				owner: profiles,
				partnerId: partnerIdOfSession(),
			})
			.from(sessionRequests)
			// A proposal has no Session until it is approved (ADR-0006).
			.leftJoin(sessions, eq(sessions.id, sessionRequests.sessionId))
			.leftJoin(profiles, eq(profiles.id, sessions.ownerId))
			.where(and(eq(sessionRequests.requesterId, requesterId), page.after))
			.orderBy(...page.orderBy)
			.limit(page.limit)
	);
}

/**
 * Pending requests to join the Owner's published Sessions that have not
 * started yet, with their Sessions and Requesters.
 */
export async function getPendingJoinRequestsForOwner(ownerId: string) {
	return db
		.select({
			request: sessionRequests,
			session: sessions,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(sessions, eq(sessions.id, sessionRequests.sessionId))
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(
			and(
				eq(sessions.ownerId, ownerId),
				eq(sessionRequests.status, "pending"),
				isNull(sessionRequests.availabilityId),
				gt(sessions.startsAt, new Date()),
			),
		);
}

/**
 * Pending proposals within the Owner's Availabilities (deleted ones included,
 * since their proposals can still be Declined) whose time has not started,
 * with their Availabilities and Requesters.
 */
export async function getPendingProposalsForOwner(ownerId: string) {
	return db
		.select({
			request: sessionRequests,
			availability: availabilities,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(
			availabilities,
			eq(availabilities.id, sessionRequests.availabilityId),
		)
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(
			and(
				eq(availabilities.ownerId, ownerId),
				eq(sessionRequests.status, "pending"),
				gt(sessionRequests.proposedStartsAt, new Date()),
			),
		);
}
