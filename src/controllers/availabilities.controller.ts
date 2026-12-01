import { type Request, type Response } from "express";

import * as availability from "../availability/index.js";
import { UnauthorizedError } from "../errors/index.js";
import { toPaginationInput } from "../lib/pagination.js";
import * as availabilityService from "../services/availabilities.service.js";
import type { CreateAvailabilityResponseDto } from "../types/availability.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import {
	browseAvailabilitiesQuerySchema,
	createAvailabilitySchema,
	updateAvailabilitySchema,
} from "../validation/availability.schema.js";
import { parseInput } from "../validation/parse-input.js";
import { parseAvailabilityId } from "./availability-params.js";

export async function createAvailability(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const body = parseInput(
		createAvailabilitySchema,
		req.body,
		"Validation failed.",
	);

	const availabilityId = await availability.create({
		...body,
		ownerId: req.user.id,
	});
	const response: CreateAvailabilityResponseDto = { availabilityId };

	res.status(201).json(response);
}

export async function browseAvailabilities(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { cursor, limit, ...filters } = parseInput(
		browseAvailabilitiesQuerySchema,
		req.query,
		"Invalid query parameters.",
	);
	const page = await availabilityService.browseAvailabilities({
		...filters,
		...toPaginationInput({ limit, cursor }),
		viewerId: req.user.id,
	});

	res.status(200).json(page);
}

export async function getOwnAvailabilities(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const query = parseInput(
		paginationQuerySchema,
		req.query,
		"Invalid query parameters.",
	);

	const page = await availabilityService.getOwnedAvailabilities(
		req.user.id,
		toPaginationInput(query),
	);

	res.status(200).json(page);
}

export async function getAvailabilityById(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const dto = await availabilityService.getAvailabilityById(
		availabilityId,
		req.user.id,
	);

	res.status(200).json(dto);
}

export async function updateAvailability(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const changes = parseInput(
		updateAvailabilitySchema,
		req.body,
		"Validation failed.",
	);

	await availability.update({
		ownerId: req.user.id,
		availabilityId,
		changes,
	});

	const dto = await availabilityService.getAvailabilityById(
		availabilityId,
		req.user.id,
	);

	res.status(200).json(dto);
}

export async function deleteAvailability(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);

	await availability.remove({ ownerId: req.user.id, availabilityId });

	res.status(204).send();
}

export async function getOpenings(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const availabilityId = parseAvailabilityId(req);
	const dto = await availabilityService.getOpenings(availabilityId);

	res.status(200).json(dto);
}
