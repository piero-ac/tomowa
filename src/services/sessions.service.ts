import * as sessionRepository from "../repositories/sessions.repository.js";
import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
} from "../errors/index.js";
import {
	toBookedSessionDto,
	toOwnedSessionDto,
	toSessionWithOwnerDto,
} from "../mappers/session.mapper.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";

export async function getSessions(input: PaginationInput) {
	const rows = await sessionRepository.getSessions(input);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toSessionWithOwnerDto(row),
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
		(row) => toOwnedSessionDto(row),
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
		(row) => toBookedSessionDto(row),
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

	const canViewMeetingLink =
		result.session.ownerId === viewerId ||
		(await sessionRepository.isApprovedRequester(sessionId, viewerId));

	return toSessionWithOwnerDto(result, canViewMeetingLink);
}

export async function deleteSession(sessionId: string, ownerId: string) {
	const result = await sessionRepository.deleteOrCancelSession(
		sessionId,
		ownerId,
	);

	switch (result.outcome) {
		case "deleted":
		case "cancelled":
			return;

		case "session_not_found":
			throw new NotFoundError("Session not found.");

		case "forbidden":
			throw new ForbiddenError(
				"Only the session owner can delete or cancel it.",
			);

		case "session_started":
			throw new ConflictError("Started sessions cannot be cancelled.");

		case "session_not_cancellable":
			throw new ConflictError(
				"Completed or cancelled sessions cannot be cancelled.",
			);

		default: {
			const unhandledResult: never = result;

			throw new Error(
				`Unhandled session cancellation result: ${JSON.stringify(unhandledResult)}`,
			);
		}
	}
}
