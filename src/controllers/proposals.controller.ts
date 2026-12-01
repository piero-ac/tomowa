import type { Request, Response } from "express";

import { UnauthorizedError } from "../errors/index.js";
import { toSessionRequestDto } from "../mappers/session-request.mapper.js";
import { toPaginationInput } from "../lib/pagination.js";
import * as scheduling from "../scheduling/index.js";
import * as sessionRequestService from "../services/session-requests.service.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import { parseInput } from "../validation/parse-input.js";
import {
	createProposalSchema,
	proposalParamsSchema,
} from "../validation/session-request.schema.js";
import { parseAvailabilityId } from "./availability-params.js";

export async function getProposals(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const query = parseInput(
		paginationQuerySchema,
		req.query,
		"Invalid query parameters.",
	);

	const page = await sessionRequestService.getProposals(
		availabilityId,
		req.user.id,
		toPaginationInput(query),
	);

	res.status(200).json(page);
}

export async function createProposal(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const body = parseInput(
		createProposalSchema,
		req.body ?? {},
		"Validation failed.",
	);

	const proposal = await scheduling.propose({
		requesterId: req.user.id,
		availabilityId,
		...body,
	});

	res.status(201).json(toSessionRequestDto(proposal));
}

function parseProposalParams(req: Request) {
	return parseInput(
		proposalParamsSchema,
		req.params,
		"Invalid availability or request ID.",
	);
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
