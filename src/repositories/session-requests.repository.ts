import { db } from "../db/index.js";
import { profiles, sessionRequests, sessions } from "../db/schema.js";
import { and, desc, eq, lt, or } from "drizzle-orm";
import type { PaginationInput } from "../types/pagination.js";

function newestFirstCursor(input: PaginationInput) {
	return input.cursor
		? or(
				lt(sessionRequests.createdAt, input.cursor.sortValue),
				and(
					eq(sessionRequests.createdAt, input.cursor.sortValue),
					lt(sessionRequests.id, input.cursor.id),
				),
			)
		: undefined;
}

export async function getSessionRequests(
	sessionId: string,
	input: PaginationInput,
) {
	const cursorCondition = newestFirstCursor(input);

	return db
		.select({
			request: sessionRequests,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(and(eq(sessionRequests.sessionId, sessionId), cursorCondition))
		.orderBy(desc(sessionRequests.createdAt), desc(sessionRequests.id))
		.limit(input.limit + 1);
}

/** Proposals within an Availability, with their Requesters, newest first. */
export async function getProposals(
	availabilityId: string,
	input: PaginationInput,
) {
	return db
		.select({
			request: sessionRequests,
			requester: profiles,
		})
		.from(sessionRequests)
		.innerJoin(profiles, eq(profiles.id, sessionRequests.requesterId))
		.where(
			and(
				eq(sessionRequests.availabilityId, availabilityId),
				newestFirstCursor(input),
			),
		)
		.orderBy(desc(sessionRequests.createdAt), desc(sessionRequests.id))
		.limit(input.limit + 1);
}

export async function getUserSessionRequests(
	requesterId: string,
	input: PaginationInput,
) {
	const cursorCondition = newestFirstCursor(input);

	return (
		db
			.select({
				request: sessionRequests,
				session: sessions,
				owner: profiles,
			})
			.from(sessionRequests)
			// A proposal has no Session until it is approved (ADR-0006).
			.leftJoin(sessions, eq(sessions.id, sessionRequests.sessionId))
			.leftJoin(profiles, eq(profiles.id, sessions.ownerId))
			.where(and(eq(sessionRequests.requesterId, requesterId), cursorCondition))
			.orderBy(desc(sessionRequests.createdAt), desc(sessionRequests.id))
			.limit(input.limit + 1)
	);
}
