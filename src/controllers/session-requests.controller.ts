import type { Request, Response } from "express";

import { UnauthorizedError } from "../errors/index.js";
import { toSessionRequestDto } from "../mappers/session-request.mapper.js";
import * as scheduling from "../scheduling/index.js";
import * as sessionRequestService from "../services/session-requests.service.js";
import { sessionIdSchema } from "../validation/session.schema.js";
import {
	createSessionRequestSchema,
	sessionRequestParamsSchema,
} from "../validation/session-request.schema.js";
import { toPaginationInput } from "../lib/pagination.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import { parseInput } from "../validation/parse-input.js";

function parseSessionRequestParams(req: Request) {
	return parseInput(
		sessionRequestParamsSchema,
		req.params,
		"Invalid session or request ID.",
	);
}

export async function createSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId } = parseInput(
		sessionIdSchema,
		req.params,
		"Invalid session ID.",
	);
	const { message } = parseInput(
		createSessionRequestSchema,
		req.body,
		"Validation failed.",
	);

	const createdRequest = await scheduling.request({
		requesterId: req.user.id,
		sessionId,
		message,
	});

	res.status(201).json(toSessionRequestDto(createdRequest));
}

export async function getSessionRequests(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId } = parseInput(
		sessionIdSchema,
		req.params,
		"Invalid session ID.",
	);
	const query = parseInput(
		paginationQuerySchema,
		req.query,
		"Invalid query parameters.",
	);

	const page = await sessionRequestService.getSessionRequests(
		sessionId,
		req.user.id,
		toPaginationInput(query),
	);

	res.status(200).json(page);
}

export async function declineSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId, requestId } = parseSessionRequestParams(req);

	const declinedRequest = await scheduling.decline({
		ownerId: req.user.id,
		sessionId,
		requestId,
	});

	res.status(200).json(toSessionRequestDto(declinedRequest));
}

export async function cancelSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId, requestId } = parseSessionRequestParams(req);

	const cancelledRequest = await scheduling.cancelSessionRequest({
		requesterId: req.user.id,
		sessionId,
		requestId,
	});

	res.status(200).json(toSessionRequestDto(cancelledRequest));
}

export async function approveSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId, requestId } = parseSessionRequestParams(req);

	const approvedRequest = await scheduling.approve({
		ownerId: req.user.id,
		sessionId,
		requestId,
	});

	res.status(200).json(toSessionRequestDto(approvedRequest));
}
