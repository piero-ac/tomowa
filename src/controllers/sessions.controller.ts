import { type Request, type Response } from "express";
import {
	createSessionSchema,
	sessionIdSchema,
	updateSessionSchema,
} from "../validation/session.schema.js";
import { z } from "zod";
import * as sessionService from "../services/sessions.service.js";
import * as scheduling from "../scheduling/index.js";
import { toSessionDto } from "../mappers/session.mapper.js";
import { BadRequestError, UnauthorizedError } from "../errors/index.js";
import { decodeCursor } from "../lib/pagination.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import type { CreateSessionResponseDto } from "../types/session.js";

export async function getSessions(req: Request, res: Response) {
	const result = paginationQuerySchema.safeParse(req.query);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid query parameters.",
			z.flattenError(result.error),
		);
	}

	const page = await sessionService.getSessions({
		limit: result.data.limit,
		...(result.data.cursor
			? {
					cursor: decodeCursor(result.data.cursor),
				}
			: {}),
	});

	res.status(200).json(page);
}

export async function getSessionById(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const result = sessionIdSchema.safeParse(req.params);

	if (!result.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(result.error),
		);
	}

	const session = await sessionService.getSessionById(
		result.data.sessionId,
		req.user.id,
	);

	res.status(200).json(session);
}

export async function createSession(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const result = createSessionSchema.safeParse(req.body);

	if (!result.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(result.error),
		);
	}

	const sessionId = await scheduling.publish({
		...result.data,
		ownerId: req.user.id,
	});
	const response: CreateSessionResponseDto = { sessionId };

	res.status(201).json(response);
}

export async function updateSession(req: Request, res: Response) {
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

	const bodyResult = updateSessionSchema.safeParse(req.body);

	if (!bodyResult.success) {
		const errors = z.flattenError(bodyResult.error);
		throw new BadRequestError("Validation failed.", errors);
	}

	const updatedSession = await scheduling.update({
		ownerId: req.user.id,
		sessionId: paramsResult.data.sessionId,
		changes: bodyResult.data,
	});

	res.status(200).json(toSessionDto(updatedSession, true));
}

export async function deleteSession(req: Request, res: Response) {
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

	await scheduling.cancelSession({
		ownerId: req.user.id,
		sessionId: paramsResult.data.sessionId,
	});

	res.status(204).send();
}
