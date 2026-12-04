import * as sessionRepository from "../repositories/sessions.repository.js";
import { NotFoundError } from "../errors/index.js";
import type { SelectSession } from "../db/schema.js";
import {
	toBookedSessionDto,
	toOwnedSessionDto,
	toSessionDto,
	toSessionWithOwnerDto,
} from "../mappers/session.mapper.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";

// Every Session is mapped for its viewer, who sees the Meeting Link only as
// the Session's Owner or Partner (visibility/meeting-link.ts).

export async function getSessions(viewerId: string, input: PaginationInput) {
	const rows = await sessionRepository.getSessions(input);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toSessionWithOwnerDto(row, viewerId),
		(row) => ({
			sortValue: row.session.startsAt,
			id: row.session.id,
		}),
	);
}

export async function getOwnedSessions(
	ownerId: string,
	input: PaginationInput,
) {
	const rows = await sessionRepository.getOwnedSessions(ownerId, input);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toOwnedSessionDto(row, ownerId),
		(row) => ({
			sortValue: row.session.startsAt,
			id: row.session.id,
		}),
	);
}

export async function getBookedSessionsForUser(
	userId: string,
	input: PaginationInput,
) {
	const rows = await sessionRepository.getBookedSessionsForUser(userId, input);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toBookedSessionDto(row, userId),
		(row) => ({
			sortValue: row.session.startsAt,
			id: row.session.id,
		}),
	);
}

export async function getSessionById(sessionId: string, viewerId: string) {
	const result = await sessionRepository.getSessionWithOwnerById(sessionId);

	if (!result) {
		throw new NotFoundError("Session not found.");
	}

	return toSessionWithOwnerDto(result, viewerId);
}

/** A Session the Scheduling module just wrote, as `viewerId` sees it. */
export async function toWrittenSessionDto(
	session: SelectSession,
	viewerId: string,
) {
	const partnerId = await sessionRepository.getPartnerIdOfSession(session.id);

	return toSessionDto({ session, partnerId }, viewerId);
}
