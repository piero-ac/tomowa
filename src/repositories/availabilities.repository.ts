import {
	and,
	asc,
	desc,
	eq,
	inArray,
	isNull,
	lt,
	ne,
	or,
	sql,
} from "drizzle-orm";

import { db } from "../db/index.js";
import {
	availabilities,
	availabilityWindows,
	profiles,
	type SelectAvailabilityWindow,
} from "../db/schema.js";
import type { PaginationInput } from "../types/pagination.js";

export interface BrowseAvailabilitiesInput extends PaginationInput {
	viewerId: string;
	targetLanguage?: string;
	helpLanguage?: string;
}

function newestFirstCursor(input: PaginationInput) {
	return input.cursor
		? or(
				lt(availabilities.createdAt, input.cursor.sortValue),
				and(
					eq(availabilities.createdAt, input.cursor.sortValue),
					lt(availabilities.id, input.cursor.id),
				),
			)
		: undefined;
}

function sameLanguage(
	column: typeof availabilities.targetLanguage,
	value?: string,
) {
	return value === undefined
		? undefined
		: eq(sql`lower(${column})`, value.toLowerCase());
}

/** Live Availabilities of other Owners, newest first. */
export async function browseAvailabilities(input: BrowseAvailabilitiesInput) {
	return db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				isNull(availabilities.deletedAt),
				ne(availabilities.ownerId, input.viewerId),
				sameLanguage(availabilities.targetLanguage, input.targetLanguage),
				sameLanguage(availabilities.helpLanguage, input.helpLanguage),
				newestFirstCursor(input),
			),
		)
		.orderBy(desc(availabilities.createdAt), desc(availabilities.id))
		.limit(input.limit + 1);
}

/** The Owner's own live Availabilities, newest first. */
export async function getOwnedAvailabilities(
	ownerId: string,
	input: PaginationInput,
) {
	return db
		.select({ availability: availabilities, owner: profiles })
		.from(availabilities)
		.innerJoin(profiles, eq(profiles.id, availabilities.ownerId))
		.where(
			and(
				eq(availabilities.ownerId, ownerId),
				isNull(availabilities.deletedAt),
				newestFirstCursor(input),
			),
		)
		.orderBy(desc(availabilities.createdAt), desc(availabilities.id))
		.limit(input.limit + 1);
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
