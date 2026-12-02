import { and, asc, eq, exists, inArray, ne } from "drizzle-orm";

import { db } from "../db/index.js";
import { availabilities, profiles } from "../db/schema.js";
import { nextPage, type PageOrder } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";
import {
	liveAvailabilityMatching,
	type LanguageFilters,
} from "./availabilities.repository.js";

export interface ListOwnersInput extends PaginationInput, LanguageFilters {
	viewerId: string;
}

const newestProfileFirst: PageOrder = {
	sortColumn: profiles.createdAt,
	idColumn: profiles.id,
	direction: "desc",
};

/**
 * Profiles of other people with at least one live Availability matching the
 * filters, newest Profile first. Paging by Profile keeps each Owner on one page.
 */
export async function listOwners(input: ListOwnersInput) {
	const page = nextPage(newestProfileFirst, input);

	return db
		.select()
		.from(profiles)
		.where(
			and(
				ne(profiles.id, input.viewerId),
				exists(
					db
						.select({ id: availabilities.id })
						.from(availabilities)
						.where(
							and(
								eq(availabilities.ownerId, profiles.id),
								liveAvailabilityMatching(input),
							),
						),
				),
				page.after,
			),
		)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

/** The given Owners' live Availabilities matching the filters, oldest first. */
export async function getMatchingAvailabilities(
	ownerIds: string[],
	filters: LanguageFilters,
) {
	if (ownerIds.length === 0) {
		return [];
	}

	return db
		.select()
		.from(availabilities)
		.where(
			and(
				inArray(availabilities.ownerId, ownerIds),
				liveAvailabilityMatching(filters),
			),
		)
		.orderBy(asc(availabilities.createdAt), asc(availabilities.id));
}
