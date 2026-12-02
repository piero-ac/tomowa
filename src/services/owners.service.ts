import { buildPaginatedResponse } from "../lib/pagination.js";
import {
	toAvailabilitySummaryDto,
	toOwnerDto,
} from "../mappers/owner.mapper.js";
import * as availabilityRepository from "../repositories/availabilities.repository.js";
import * as ownerRepository from "../repositories/owners.repository.js";
import type { AvailabilitySummaryDto } from "../types/owner.js";

/**
 * One entry per Owner with a live Availability matching the filters, each
 * with a summary of every such Availability. The viewer is never listed.
 */
export async function listOwners(input: ownerRepository.ListOwnersInput) {
	const rows = await ownerRepository.listOwners(input);
	const pageOwnerIds = rows.slice(0, input.limit).map((owner) => owner.id);
	const matching = await ownerRepository.getMatchingAvailabilities(
		pageOwnerIds,
		input,
	);
	const windowsById = await availabilityRepository.getWindowsByAvailabilityId(
		matching.map((availability) => availability.id),
	);

	const summariesByOwnerId = new Map<string, AvailabilitySummaryDto[]>();
	for (const availability of matching) {
		const summaries = summariesByOwnerId.get(availability.ownerId) ?? [];
		summaries.push(
			toAvailabilitySummaryDto(
				availability,
				windowsById.get(availability.id) ?? [],
			),
		);
		summariesByOwnerId.set(availability.ownerId, summaries);
	}

	return buildPaginatedResponse(
		rows,
		input.limit,
		(owner) => toOwnerDto(owner, summariesByOwnerId.get(owner.id) ?? []),
		(owner) => ({ sortValue: owner.createdAt, id: owner.id }),
	);
}
