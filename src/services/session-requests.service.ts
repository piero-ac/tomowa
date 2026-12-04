import { ForbiddenError, NotFoundError } from "../errors/index.js";
import {
	toJoinRequestToReviewDto,
	toProposalToReviewDto,
	toUserSessionRequestDto,
	toSessionRequestWithRequesterDto,
} from "../mappers/session-request.mapper.js";
import { availabilityMessages } from "../availability/index.js";
import * as availabilityRepository from "../repositories/availabilities.repository.js";
import * as sessionRequestRepository from "../repositories/session-requests.repository.js";
import * as sessionRepository from "../repositories/sessions.repository.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";
import type { RequestsToReviewDto } from "../types/session-request.js";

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
		(row) => toUserSessionRequestDto(row, requesterId),
		(row) => ({
			sortValue: row.request.createdAt,
			id: row.request.id,
		}),
	);
}

/**
 * Every pending Session Request awaiting the Owner's decision, of both kinds,
 * whose time has not started: soonest first, then by request ID.
 */
export async function getRequestsToReview(
	ownerId: string,
): Promise<RequestsToReviewDto> {
	const [joinRequests, proposals] = await Promise.all([
		sessionRequestRepository.getPendingJoinRequestsForOwner(ownerId),
		sessionRequestRepository.getPendingProposalsForOwner(ownerId),
	]);

	const items = [
		...joinRequests.map(toJoinRequestToReviewDto),
		...proposals.map(toProposalToReviewDto),
	].sort(
		(a, b) =>
			Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
			a.requestId.localeCompare(b.requestId),
	);

	return { items, total: items.length };
}
