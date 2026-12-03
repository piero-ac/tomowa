import { type Request, type Response } from "express";

import { UnauthorizedError } from "../errors/index.js";
import { toPaginationInput } from "../lib/pagination.js";
import * as ownerService from "../services/owners.service.js";
import {
	listOwnersQuerySchema,
	ownerIdSchema,
} from "../validation/owner.schema.js";
import { parseInput } from "../validation/parse-input.js";

export async function listOwners(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { cursor, limit, ...filters } = parseInput(
		listOwnersQuerySchema,
		req.query,
		"Invalid query parameters.",
	);
	const page = await ownerService.listOwners({
		...filters,
		...toPaginationInput({ limit, cursor }),
		viewerId: req.user.id,
	});

	res.status(200).json(page);
}

export async function getOwnerAvailabilities(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const { ownerId } = parseInput(
		ownerIdSchema,
		req.params,
		"Invalid owner ID.",
	);
	const dto = await ownerService.getOwnerAvailabilities(ownerId);

	res.status(200).json(dto);
}
