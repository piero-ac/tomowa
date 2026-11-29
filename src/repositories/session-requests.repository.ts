import { db } from "../db/index.js";
import { profiles, sessionRequests, sessions } from "../db/schema.js";
import { and, desc, eq, lt, or } from "drizzle-orm";
import type { PaginationInput } from "../types/pagination.js";

export async function getSessionRequests(
	sessionId: string,
	input: PaginationInput,
) {
	const cursorCondition = input.cursor
		? or(
				lt(sessionRequests.createdAt, input.cursor.sortValue),
				and(
					eq(sessionRequests.createdAt, input.cursor.sortValue),
					lt(sessionRequests.id, input.cursor.id),
				),
			)
		: undefined;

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

export async function getUserSessionRequests(
	requesterId: string,
	input: PaginationInput,
) {
	const cursorCondition = input.cursor
		? or(
				lt(sessionRequests.createdAt, input.cursor.sortValue),
				and(
					eq(sessionRequests.createdAt, input.cursor.sortValue),
					lt(sessionRequests.id, input.cursor.id),
				),
			)
		: undefined;

	return db
		.select({
			request: sessionRequests,
			session: sessions,
			owner: profiles,
		})
		.from(sessionRequests)
		.innerJoin(sessions, eq(sessions.id, sessionRequests.sessionId))
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.where(and(eq(sessionRequests.requesterId, requesterId), cursorCondition))
		.orderBy(desc(sessionRequests.createdAt), desc(sessionRequests.id))
		.limit(input.limit + 1);
}
