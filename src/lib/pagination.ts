import {
	and,
	asc,
	type Column,
	desc,
	eq,
	gt,
	lt,
	or,
	type SQL,
} from "drizzle-orm";
import { z } from "zod";

import { BadRequestError } from "../errors/index.js";
import type {
	PageCursor,
	PaginatedResponse,
	PaginationInput,
} from "../types/pagination.js";

const cursorPayloadSchema = z
	.object({
		version: z.literal(1),
		sortValue: z.iso.datetime(),
		id: z.uuid(),
	})
	.strict();

export function encodeCursor(cursor: PageCursor) {
	const payload = JSON.stringify({
		version: 1,
		sortValue: cursor.sortValue.toISOString(),
		id: cursor.id,
	});

	return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(value: string): PageCursor {
	try {
		const decoded = Buffer.from(value, "base64url").toString("utf8");

		const result = cursorPayloadSchema.safeParse(JSON.parse(decoded));

		if (!result.success) {
			throw new Error("Invalid cursor payload.");
		}

		return {
			sortValue: new Date(result.data.sortValue),
			id: result.data.id,
		};
	} catch {
		throw new BadRequestError("Invalid pagination cursor.");
	}
}

/** Turns a validated pagination query into repository input, decoding its cursor. */
export function toPaginationInput(query: {
	limit: number;
	cursor?: string | undefined;
}): PaginationInput {
	return {
		limit: query.limit,
		...(query.cursor ? { cursor: decodeCursor(query.cursor) } : {}),
	};
}

export function buildPaginatedResponse<TRow, TItem>(
	rows: TRow[],
	limit: number,
	mapItem: (row: TRow) => TItem,
	getCursor: (row: TRow) => PageCursor,
): PaginatedResponse<TItem> {
	const hasMore = rows.length > limit;
	const pageRows = rows.slice(0, limit);
	const lastRow = pageRows.at(-1);

	return {
		items: pageRows.map(mapItem),
		nextCursor: hasMore && lastRow ? encodeCursor(getCursor(lastRow)) : null,
	};
}

export interface PageOrder {
	sortColumn: Column;
	idColumn: Column;
	direction: "asc" | "desc";
}

export interface NextPage {
	/** Rows after the cursor, or undefined on the first page. */
	after: SQL | undefined;
	orderBy: [SQL, SQL];
	/** One more than the page size, so buildPaginatedResponse can tell if there's more. */
	limit: number;
}

/**
 * The keyset query for one page of a list sorted by `sortColumn` then
 * `idColumn`, both in `direction`.
 */
export function nextPage(order: PageOrder, input: PaginationInput): NextPage {
	const { sortColumn, idColumn, direction } = order;
	const beyond = direction === "asc" ? gt : lt;
	const sort = direction === "asc" ? asc : desc;

	return {
		after: input.cursor
			? or(
					beyond(sortColumn, input.cursor.sortValue),
					and(
						eq(sortColumn, input.cursor.sortValue),
						beyond(idColumn, input.cursor.id),
					),
				)
			: undefined,
		orderBy: [sort(sortColumn), sort(idColumn)],
		limit: input.limit + 1,
	};
}
