import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
	availabilities,
	availabilityWindows,
	profiles,
	type SelectAvailabilityWindow,
} from "../db/schema.js";
import { nextPage, type PageOrder } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";

export interface LanguageFilters {
	targetLanguage?: string;
	helpLanguage?: string;
}

export interface BrowseAvailabilitiesInput
	extends PaginationInput, LanguageFilters {
	viewerId: string;
}

const newestFirst: PageOrder = {
	sortColumn: availabilities.createdAt,
	idColumn: availabilities.id,
	direction: "desc",
};

function sameLanguage(
	column: typeof availabilities.targetLanguage,
	value?: string,
) {
	return value === undefined
		? undefined
		: eq(sql`lower(${column})`, value.toLowerCase());
}

/**
 * Live Availabilities matching the language filters (case-insensitive exact
 * match); a filter left out matches any language.
 */
export function liveAvailabilityMatching(filters: LanguageFilters) {
	return and(
		isNull(availabilities.deletedAt),
		sameLanguage(availabilities.targetLanguage, filters.targetLanguage),
		sameLanguage(availabilities.helpLanguage, filters.helpLanguage),
	);
}

/** Live Availabilities of other Owners, newest first. */
export async function browseAvailabilities(input: BrowseAvailabilitiesInput) {
	const page = nextPage(newestFirst, input);

	return db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				liveAvailabilityMatching(input),
				ne(availabilities.ownerId, input.viewerId),
				page.after,
			),
		)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

/** The Owner's own live Availabilities, newest first. */
export async function getOwnedAvailabilities(
	ownerId: string,
	input: PaginationInput,
) {
	const page = nextPage(newestFirst, input);

	return db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				eq(availabilities.ownerId, ownerId),
				isNull(availabilities.deletedAt),
				page.after,
			),
		)
		.orderBy(...page.orderBy)
		.limit(page.limit);
}

/** Every live Availability of one Owner, oldest first. */
export async function getAllLiveAvailabilitiesOf(ownerId: string) {
	return db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				eq(availabilities.ownerId, ownerId),
				isNull(availabilities.deletedAt),
			),
		)
		.orderBy(asc(availabilities.createdAt), asc(availabilities.id));
}

export async function getLiveAvailabilityWithOwner(availabilityId: string) {
	const [result] = await db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				eq(availabilities.id, availabilityId),
				isNull(availabilities.deletedAt),
			),
		)
		.limit(1);

	return result ?? null;
}

/** An Availability by id, deleted or not. */
export async function getAvailabilityById(availabilityId: string) {
	const [result] = await db
		.select()
		.from(availabilities)
		.where(eq(availabilities.id, availabilityId))
		.limit(1);

	return result ?? null;
}

/** Windows of the given Availabilities, grouped by Availability id. */
export async function getWindowsByAvailabilityId(
	availabilityIds: string[],
): Promise<Map<string, SelectAvailabilityWindow[]>> {
	const windowsById = new Map<string, SelectAvailabilityWindow[]>();

	if (availabilityIds.length === 0) {
		return windowsById;
	}

	const rows = await db
		.select()
		.from(availabilityWindows)
		.where(inArray(availabilityWindows.availabilityId, availabilityIds))
		.orderBy(
			asc(availabilityWindows.weekday),
			asc(availabilityWindows.startMinute),
		);

	for (const row of rows) {
		const windows = windowsById.get(row.availabilityId) ?? [];
		windows.push(row);
		windowsById.set(row.availabilityId, windows);
	}

	return windowsById;
}
