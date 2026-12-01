import { db } from "../db/index.js";
import { profiles, sessionRequests, sessions } from "../db/schema.js";
import { and, eq } from "drizzle-orm";
import { nextPage, type PageOrder } from "../lib/pagination.js";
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
