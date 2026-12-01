import { and, eq, gte, isNull, or, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
	profiles,
	sessionRequests,
	sessions,
	type SelectProfile,
	type SelectSession,
} from "../db/schema.js";
import { nextPage, type PageOrder } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";

const soonestFirst: PageOrder = {
	sortColumn: sessions.startsAt,
	idColumn: sessions.id,
	direction: "asc",
};

const latestStartFirst: PageOrder = {
	sortColumn: sessions.startsAt,
	idColumn: sessions.id,
	direction: "desc",
};

export async function getSessions(input: PaginationInput) {
	const page = nextPage(soonestFirst, input);

	return db
		.select({
			session: {
				id: sessions.id,
				ownerId: sessions.ownerId,
				title: sessions.title,
				targetLanguage: sessions.targetLanguage,
				helpLanguage: sessions.helpLanguage,
				startsAt: sessions.startsAt,
				durationMinutes: sessions.durationMinutes,
				status: sessions.status,
				imageKey: sessions.imageKey,
				description: sessions.description,
				createdAt: sessions.createdAt,
				updatedAt: sessions.updatedAt,
			},
			owner: profiles,
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.where(
			and(
				eq(sessions.status, "open"),
				gte(sessions.startsAt, new Date()),
				// Sessions created from an Availability are unlisted (ADR-0006).
				isNull(sessions.availabilityId),
				page.after,
			),
		)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

export async function getOwnedSessions(
	ownerId: string,
	input: PaginationInput,
) {
	const page = nextPage(latestStartFirst, input);

	return db
		.select({
			session: sessions,
			owner: profiles,
			pendingRequestCount:
				sql<number>`count(${sessionRequests.id}) filter (where ${sessionRequests.status} = 'pending')`.mapWith(
					Number,
				),
			approvedRequestCount:
				sql<number>`count(${sessionRequests.id}) filter (where ${sessionRequests.status} = 'approved')`.mapWith(
					Number,
				),
			declinedRequestCount:
				sql<number>`count(${sessionRequests.id}) filter (where ${sessionRequests.status} = 'declined')`.mapWith(
					Number,
				),
			cancelledRequestCount:
				sql<number>`count(${sessionRequests.id}) filter (where ${sessionRequests.status} = 'cancelled')`.mapWith(
					Number,
				),
			totalRequestCount: sql<number>`count(${sessionRequests.id})`.mapWith(
				Number,
			),
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.leftJoin(sessionRequests, eq(sessionRequests.sessionId, sessions.id))
		.where(and(eq(sessions.ownerId, ownerId), page.after))
		.groupBy(sessions.id, profiles.id)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

export async function getBookedSessionsForUser(
	userId: string,
	input: PaginationInput,
) {
	const page = nextPage(soonestFirst, input);

	return db
		.select({
			session: sessions,
			owner: profiles,
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.leftJoin(
			sessionRequests,
			and(
				eq(sessionRequests.sessionId, sessions.id),
				eq(sessionRequests.status, "approved"),
			),
		)
		.where(
			and(
				eq(sessions.status, "booked"),
				gte(sessions.startsAt, new Date()),
				or(
					eq(sessions.ownerId, userId),
					eq(sessionRequests.requesterId, userId),
				),
				page.after,
			),
		)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

export async function getSessionById(
	sessionId: string,
): Promise<SelectSession | null> {
	const [session] = await db
		.select()
		.from(sessions)
		.where(eq(sessions.id, sessionId))
		.limit(1);

	return session ?? null;
}

export async function getSessionWithOwnerById(
	sessionId: string,
): Promise<{ session: SelectSession; owner: SelectProfile } | null> {
	const [result] = await db
		.select({
			session: sessions,
			owner: profiles,
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.where(eq(sessions.id, sessionId))
		.limit(1);

	return result ?? null;
}

export async function isApprovedRequester(
	sessionId: string,
	requesterId: string,
) {
	const [request] = await db
		.select({
			id: sessionRequests.id,
		})
		.from(sessionRequests)
		.where(
			and(
				eq(sessionRequests.sessionId, sessionId),
				eq(sessionRequests.requesterId, requesterId),
				eq(sessionRequests.status, "approved"),
			),
		)
		.limit(1);

	return request !== undefined;
}
