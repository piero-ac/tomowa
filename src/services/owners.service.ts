import { NotFoundError } from "../errors/index.js";
import { buildPaginatedResponse } from "../lib/pagination.js";
import { toAvailabilityDto } from "../mappers/availability.mapper.js";
import {
	toAvailabilitySummaryDto,
	toOwnerDto,
} from "../mappers/owner.mapper.js";
import { toPublicProfileDto } from "../mappers/profile.mapper.js";
import * as availabilityRepository from "../repositories/availabilities.repository.js";
import * as ownerRepository from "../repositories/owners.repository.js";
import * as profileRepository from "../repositories/profiles.repository.js";
import type {
	AvailabilitySummaryDto,
	OwnerAvailabilitiesDto,
} from "../types/owner.js";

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

/**
 * One Owner's public Profile and every live Availability, oldest first.
 * Meeting Links are left out for everyone, the Owner included.
 */
export async function getOwnerAvailabilities(
	ownerId: string,
): Promise<OwnerAvailabilitiesDto> {
	const owner = await profileRepository.getProfileByUserId(ownerId);

	if (!owner) {
		throw new NotFoundError("Owner not found.");
	}

	const rows = await availabilityRepository.getAllLiveAvailabilitiesOf(ownerId);
	const windowsById = await availabilityRepository.getWindowsByAvailabilityId(
		rows.map((row) => row.availability.id),
	);

	return {
		owner: toPublicProfileDto(owner),
		availabilities: rows.map((row) =>
			toAvailabilityDto(
				{ ...row, windows: windowsById.get(row.availability.id) ?? [] },
				false,
			),
		),
	};
}
