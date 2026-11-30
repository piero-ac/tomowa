import type { Request, Response } from "express";
import { z } from "zod";

import { BadRequestError, UnauthorizedError } from "../errors/index.js";
import { toSessionRequestDto } from "../mappers/session-request.mapper.js";
import { decodeCursor } from "../lib/pagination.js";
import * as scheduling from "../scheduling/index.js";
import * as sessionRequestService from "../services/session-requests.service.js";
import { availabilityIdSchema } from "../validation/availability.schema.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import {
	createProposalSchema,
	proposalParamsSchema,
} from "../validation/session-request.schema.js";

function parseAvailabilityId(req: Request) {
	const result = availabilityIdSchema.safeParse(req.params);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid availability ID.",
			z.flattenError(result.error),
		);
	}

	return result.data.availabilityId;
}

export async function getProposals(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const queryResult = paginationQuerySchema.safeParse(req.query);

	if (!queryResult.success) {
		throw new BadRequestError(
			"Invalid query parameters.",
			z.flattenError(queryResult.error),
		);
	}

	const page = await sessionRequestService.getProposals(
		availabilityId,
		req.user.id,
		{
			limit: queryResult.data.limit,
			...(queryResult.data.cursor
				? { cursor: decodeCursor(queryResult.data.cursor) }
				: {}),
		},
	);

	res.status(200).json(page);
}

export async function createProposal(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const bodyResult = createProposalSchema.safeParse(req.body ?? {});

	if (!bodyResult.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(bodyResult.error),
		);
	}

	const proposal = await scheduling.propose({
		requesterId: req.user.id,
		availabilityId,
		...bodyResult.data,
	});

	res.status(201).json(toSessionRequestDto(proposal));
}

function parseProposalParams(req: Request) {
	const result = proposalParamsSchema.safeParse(req.params);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid availability or request ID.",
			z.flattenError(result.error),
		);
	}

	return result.data;
}

export async function approveProposal(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const params = parseProposalParams(req);
	const approved = await scheduling.approveProposal({
		ownerId: req.user.id,
		...params,
	});

	res.status(200).json(toSessionRequestDto(approved));
}

export async function declineProposal(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const params = parseProposalParams(req);
	const declined = await scheduling.declineProposal({
		ownerId: req.user.id,
		...params,
	});

	res.status(200).json(toSessionRequestDto(declined));
}

export async function cancelProposal(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const params = parseProposalParams(req);
	const cancelled = await scheduling.cancelProposal({
		requesterId: req.user.id,
		...params,
	});

	res.status(200).json(toSessionRequestDto(cancelled));
}
