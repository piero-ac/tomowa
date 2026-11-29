import type { Request, Response } from "express";
import { z } from "zod";

import { BadRequestError, UnauthorizedError } from "../errors/index.js";
import { toSessionRequestDto } from "../mappers/session-request.mapper.js";
import * as scheduling from "../scheduling/index.js";
import * as sessionRequestService from "../services/session-requests.service.js";
import { sessionIdSchema } from "../validation/session.schema.js";
import {
	createSessionRequestSchema,
	sessionRequestParamsSchema,
} from "../validation/session-request.schema.js";
import { decodeCursor } from "../lib/pagination.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";

export async function createSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const paramsResult = sessionIdSchema.safeParse(req.params);

	if (!paramsResult.success) {
		throw new BadRequestError(
			"Invalid session ID.",
			z.flattenError(paramsResult.error),
		);
	}

	const bodyResult = createSessionRequestSchema.safeParse(req.body);

	if (!bodyResult.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(bodyResult.error),
		);
	}

	const createdRequest = await scheduling.request({
		requesterId: req.user.id,
		sessionId: paramsResult.data.sessionId,
		message: bodyResult.data.message,
	});

	res.status(201).json(toSessionRequestDto(createdRequest));
}

export async function getSessionRequests(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const paramsResult = sessionIdSchema.safeParse(req.params);

	if (!paramsResult.success) {
		throw new BadRequestError(
			"Invalid session ID.",
			z.flattenError(paramsResult.error),
		);
	}

	const queryResult = paginationQuerySchema.safeParse(req.query);

	if (!queryResult.success) {
		throw new BadRequestError(
			"Invalid query parameters.",
			z.flattenError(queryResult.error),
		);
	}

	const page = await sessionRequestService.getSessionRequests(
		paramsResult.data.sessionId,
		req.user.id,
		{
			limit: queryResult.data.limit,
			...(queryResult.data.cursor
				? {
						cursor: decodeCursor(queryResult.data.cursor),
					}
				: {}),
		},
	);

	res.status(200).json(page);
}

export async function declineSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const paramsResult = sessionRequestParamsSchema.safeParse(req.params);

	if (!paramsResult.success) {
		throw new BadRequestError(
			"Invalid session or request ID.",
			z.flattenError(paramsResult.error),
		);
	}

	const declinedRequest = await scheduling.decline({
		ownerId: req.user.id,
		sessionId: paramsResult.data.sessionId,
		requestId: paramsResult.data.requestId,
	});

	res.status(200).json(toSessionRequestDto(declinedRequest));
}

export async function cancelSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const paramsResult = sessionRequestParamsSchema.safeParse(req.params);

	if (!paramsResult.success) {
		throw new BadRequestError(
			"Invalid session or request ID.",
			z.flattenError(paramsResult.error),
		);
	}

	const cancelledRequest = await scheduling.cancelSessionRequest({
		requesterId: req.user.id,
		sessionId: paramsResult.data.sessionId,
		requestId: paramsResult.data.requestId,
	});

	res.status(200).json(toSessionRequestDto(cancelledRequest));
}

export async function approveSessionRequest(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const paramsResult = sessionRequestParamsSchema.safeParse(req.params);

	if (!paramsResult.success) {
		throw new BadRequestError(
			"Invalid session or request ID.",
			z.flattenError(paramsResult.error),
		);
	}

	const approvedRequest = await scheduling.approve({
		ownerId: req.user.id,
		sessionId: paramsResult.data.sessionId,
		requestId: paramsResult.data.requestId,
	});

	res.status(200).json(toSessionRequestDto(approvedRequest));
}
