import { type Request, type Response } from "express";
import {
	createSessionSchema,
	sessionIdSchema,
	updateSessionSchema,
} from "../validation/session.schema.js";
import * as sessionService from "../services/sessions.service.js";
import * as scheduling from "../scheduling/index.js";
import { toSessionDto } from "../mappers/session.mapper.js";
import { UnauthorizedError } from "../errors/index.js";
import { toPaginationInput } from "../lib/pagination.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import { parseInput } from "../validation/parse-input.js";
import type { CreateSessionResponseDto } from "../types/session.js";

export async function getSessions(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const query = parseInput(
		paginationQuerySchema,
		req.query,
		"Invalid query parameters.",
	);

	const page = await sessionService.getSessions(toPaginationInput(query));

	res.status(200).json(page);
}

export async function getSessionById(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId } = parseInput(
		sessionIdSchema,
		req.params,
		"Invalid session ID.",
	);

	const session = await sessionService.getSessionById(sessionId, req.user.id);

	res.status(200).json(session);
}

export async function createSession(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const body = parseInput(createSessionSchema, req.body, "Validation failed.");

	const sessionId = await scheduling.publish({
		...body,
		ownerId: req.user.id,
	});
	const response: CreateSessionResponseDto = { sessionId };

	res.status(201).json(response);
}

export async function updateSession(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId } = parseInput(
		sessionIdSchema,
		req.params,
		"Invalid session ID.",
	);
	const changes = parseInput(
		updateSessionSchema,
		req.body,
		"Validation failed.",
	);

	const updatedSession = await scheduling.update({
		ownerId: req.user.id,
		sessionId,
		changes,
	});

	res
		.status(200)
		.json(toSessionDto(updatedSession, { includeMeetingLink: true }));
}

export async function deleteSession(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { sessionId } = parseInput(
		sessionIdSchema,
		req.params,
		"Invalid session ID.",
	);

	await scheduling.cancelSession({
		ownerId: req.user.id,
		sessionId,
	});

	res.status(204).send();
}
