import { availabilityMessages } from "../availability/messages.js";
import type { SelectAvailability, SelectProfile } from "../db/schema.js";
import { NotFoundError } from "../errors/index.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import { toAvailabilityDto } from "../mappers/availability.mapper.js";
import * as availabilityRepository from "../repositories/availabilities.repository.js";
import type { PaginationInput } from "../types/pagination.js";

interface AvailabilityRow {
	availability: SelectAvailability;
	owner: SelectProfile;
}

async function toPage(
	rows: AvailabilityRow[],
	limit: number,
	viewerId: string,
) {
	const windowsById = await availabilityRepository.getWindowsByAvailabilityId(
		rows.slice(0, limit).map((row) => row.availability.id),
	);

	return buildPaginatedResponse(
		rows,
		limit,
		(row) =>
			toAvailabilityDto(
				{ ...row, windows: windowsById.get(row.availability.id) ?? [] },
				row.availability.ownerId === viewerId,
			),
		(row) => ({
			sortValue: row.availability.createdAt,
			id: row.availability.id,
		}),
	);
}

export async function browseAvailabilities(
	input: availabilityRepository.BrowseAvailabilitiesInput,
) {
	const rows = await availabilityRepository.browseAvailabilities(input);

	return toPage(rows, input.limit, input.viewerId);
}

export async function getOwnedAvailabilities(
	ownerId: string,
	input: PaginationInput,
) {
	const rows = await availabilityRepository.getOwnedAvailabilities(
		ownerId,
		input,
	);

	return toPage(rows, input.limit, ownerId);
}

/** A live Availability; the Meeting Link is shown only to its Owner. */
export async function getAvailabilityById(
	availabilityId: string,
	viewerId: string,
) {
	const row =
		await availabilityRepository.getLiveAvailabilityWithOwner(availabilityId);

	if (!row) {
		throw new NotFoundError(availabilityMessages.availabilityNotFound);
	}

	const windowsById = await availabilityRepository.getWindowsByAvailabilityId([
		availabilityId,
	]);

	return toAvailabilityDto(
		{ ...row, windows: windowsById.get(availabilityId) ?? [] },
		row.availability.ownerId === viewerId,
	);
}
