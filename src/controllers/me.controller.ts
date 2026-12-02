import type { Request, Response } from "express";
import { UnauthorizedError } from "../errors/index.js";
import { updateProfileSchema } from "../validation/profile.schema.js";
import * as sessionService from "../services/sessions.service.js";
import * as sessionRequestService from "../services/session-requests.service.js";
import * as profileService from "../services/profiles.service.js";
import { parseInput } from "../validation/parse-input.js";
import { parsePaginationQuery } from "./pagination-query.js";

export async function getCreatedSessions(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const pagination = parsePaginationQuery(req);

	const page = await sessionService.getOwnedSessions(req.user.id, pagination);

	res.status(200).json(page);
}

export async function getUserSessionRequests(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const pagination = parsePaginationQuery(req);

	const page = await sessionRequestService.getUserSessionRequests(
		req.user.id,
		pagination,
	);

	res.status(200).json(page);
}

export async function getRequestsToReview(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const requests = await sessionRequestService.getRequestsToReview(req.user.id);

	res.status(200).json(requests);
}

export async function getBookedSessions(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const pagination = parsePaginationQuery(req);

	const page = await sessionService.getBookedSessionsForUser(
		req.user.id,
		pagination,
	);

	res.status(200).json(page);
}

export async function getProfile(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const profile = await profileService.getUserProfile(req.user.id);

	res.status(200).json(profile);
}

export async function updateProfile(req: Request, res: Response) {
	if (!req.user) {
		throw new UnauthorizedError();
	}

	const changes = parseInput(
		updateProfileSchema,
		req.body,
		"Validation failed.",
	);

	const profile = await profileService.updateUserProfile(req.user.id, changes);

	res.status(200).json(profile);
}
