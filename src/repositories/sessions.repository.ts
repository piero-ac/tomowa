import { and, eq, gte, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../db/index.js";
import {
	profiles,
	sessionRequests,
	sessions,
	type SelectSession,
} from "../db/schema.js";
import { nextPage, type PageOrder } from "../lib/pagination.js";
import {
	approvedRequestOfSession,
	partnerIdOfSession,
} from "../lib/partner-relation.js";
import type { PaginationInput } from "../types/pagination.js";

const partnerProfiles = alias(profiles, "partner");

const soonestFirst: PageOrder = {
	sortColumn: sessions.startsAt,
	idColumn: sessions.id,
	direction: "asc",
};

export async function getSessions(input: PaginationInput) {
	const page = nextPage(soonestFirst, input);

	return db
		.select({
			session: sessions,
			owner: profiles,
			partnerId: partnerIdOfSession(),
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
	const page = nextPage(soonestFirst, input);

	return db
		.select({
			session: sessions,
			owner: profiles,
			partnerId: partnerIdOfSession(),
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

	// A booked Session always has its approved request, so the joins are inner.
	return db
		.select({
			session: sessions,
			owner: profiles,
			partnerId: sessionRequests.requesterId,
			partner: partnerProfiles,
			approvedRequestId: sessionRequests.id,
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.innerJoin(sessionRequests, approvedRequestOfSession())
		.innerJoin(
			partnerProfiles,
			eq(partnerProfiles.id, sessionRequests.requesterId),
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

export async function getSessionWithOwnerById(sessionId: string) {
	const [result] = await db
		.select({
			session: sessions,
			owner: profiles,
			partnerId: partnerIdOfSession(),
		})
		.from(sessions)
		.innerJoin(profiles, eq(profiles.id, sessions.ownerId))
		.where(eq(sessions.id, sessionId))
		.limit(1);

	return result ?? null;
}

/** The Partner of a Session, or null when nobody holds an approved request. */
export async function getPartnerIdOfSession(
	sessionId: string,
): Promise<string | null> {
	const [result] = await db
		.select({ partnerId: partnerIdOfSession() })
		.from(sessions)
		.where(eq(sessions.id, sessionId))
		.limit(1);

	return result?.partnerId ?? null;
}
