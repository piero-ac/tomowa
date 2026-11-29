import {
	ConflictError,
	ForbiddenError,
	NotFoundError,
} from "../errors/index.js";
import {
	toSessionRequestDto,
	toUserSessionRequestDto,
	toSessionRequestWithRequesterDto,
} from "../mappers/session-request.mapper.js";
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

export async function declineSessionRequest(
	sessionId: string,
	requestId: string,
	ownerId: string,
) {
	const request = await sessionRequestRepository.getSessionRequest(
		sessionId,
		requestId,
	);

	if (!request) {
		throw new NotFoundError("Session request not found.");
	}

	const session = await sessionRepository.getSessionById(sessionId);

	if (!session) {
		throw new NotFoundError("Session not found.");
	}

	if (session.ownerId !== ownerId) {
		throw new ForbiddenError("Only the session owner can decline requests.");
	}

	if (request.status !== "pending") {
		throw new ConflictError("Only pending requests can be declined.");
	}

	const declinedRequest = await sessionRequestRepository.declineSessionRequest(
		sessionId,
		requestId,
	);

	if (!declinedRequest) {
		throw new ConflictError(
			"Request could not be declined because its state changed.",
		);
	}

	return toSessionRequestDto(declinedRequest);
}
