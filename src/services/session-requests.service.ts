import { ForbiddenError, NotFoundError } from "../errors/index.js";
import {
	toUserSessionRequestDto,
	toSessionRequestWithRequesterDto,
} from "../mappers/session-request.mapper.js";
import { availabilityMessages } from "../availability/messages.js";
import * as availabilityRepository from "../repositories/availabilities.repository.js";
import * as sessionRequestRepository from "../repositories/session-requests.repository.js";
import * as sessionRepository from "../repositories/sessions.repository.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";

export async function getSessionRequests(
	sessionId: string,
	ownerId: string,
	input: PaginationInput,
) {
	const session = await sessionRepository.getSessionById(sessionId);

	if (!session) {
		throw new NotFoundError("Session not found.");
	}

	if (session.ownerId !== ownerId) {
		throw new ForbiddenError("Only the session owner can view its requests.");
	}

	const rows = await sessionRequestRepository.getSessionRequests(
		sessionId,
		input,
	);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toSessionRequestWithRequesterDto(row),
		(row) => ({
			sortValue: row.request.createdAt,
			id: row.request.id,
		}),
	);
}

/**
 * The proposals within an Availability, for its Owner only. A deleted
 * Availability still lists them, since its pending proposals can still be
 * Declined.
 */
export async function getProposals(
	availabilityId: string,
	ownerId: string,
	input: PaginationInput,
) {
	const availability =
		await availabilityRepository.getAvailabilityById(availabilityId);

	if (!availability) {
		throw new NotFoundError(availabilityMessages.availabilityNotFound);
	}

	if (availability.ownerId !== ownerId) {
		throw new ForbiddenError(
			"Only the Availability owner can view its requests.",
		);
	}

	const rows = await sessionRequestRepository.getProposals(
		availabilityId,
		input,
	);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toSessionRequestWithRequesterDto(row),
		(row) => ({
			sortValue: row.request.createdAt,
			id: row.request.id,
		}),
	);
}

export async function getUserSessionRequests(
	requesterId: string,
	input: PaginationInput,
) {
	const rows = await sessionRequestRepository.getUserSessionRequests(
		requesterId,
		input,
	);

	return buildPaginatedResponse(
		rows,
		input.limit,
		(row) => toUserSessionRequestDto(row),
		(row) => ({
			sortValue: row.request.createdAt,
			id: row.request.id,
		}),
	);
}
