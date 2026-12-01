import { type Request, type Response } from "express";
import { z } from "zod";

import * as availability from "../availability/index.js";
import { BadRequestError, UnauthorizedError } from "../errors/index.js";
import { toPaginationInput } from "../lib/pagination.js";
import * as availabilityService from "../services/availabilities.service.js";
import type { CreateAvailabilityResponseDto } from "../types/availability.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import {
	browseAvailabilitiesQuerySchema,
	createAvailabilitySchema,
	updateAvailabilitySchema,
} from "../validation/availability.schema.js";
import { parseAvailabilityId } from "./availability-params.js";

export async function createAvailability(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const result = createAvailabilitySchema.safeParse(req.body);

	if (!result.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(result.error),
		);
	}

	const availabilityId = await availability.create({
		...result.data,
		ownerId: req.user.id,
	});
	const response: CreateAvailabilityResponseDto = { availabilityId };

	res.status(201).json(response);
}

export async function browseAvailabilities(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const result = browseAvailabilitiesQuerySchema.safeParse(req.query);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid query parameters.",
			z.flattenError(result.error),
		);
	}

	const { cursor, limit, ...filters } = result.data;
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

	const result = paginationQuerySchema.safeParse(req.query);

	if (!result.success) {
		throw new BadRequestError(
			"Invalid query parameters.",
			z.flattenError(result.error),
		);
	}

	const page = await availabilityService.getOwnedAvailabilities(
		req.user.id,
		toPaginationInput(result.data),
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
	const result = updateAvailabilitySchema.safeParse(req.body);

	if (!result.success) {
		throw new BadRequestError(
			"Validation failed.",
			z.flattenError(result.error),
		);
	}

	await availability.update({
		ownerId: req.user.id,
		availabilityId,
		changes: result.data,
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
