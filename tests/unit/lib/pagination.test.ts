import type { SQL } from "drizzle-orm";
import { PgDialect, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

import { BadRequestError } from "../../../src/errors/index.js";
import {
	buildPaginatedResponse,
	decodeCursor,
	encodeCursor,
	nextPage,
	toPaginationInput,
} from "../../../src/lib/pagination.js";

const firstId = "10000000-0000-4000-8000-000000000001";
const secondId = "10000000-0000-4000-8000-000000000002";
const thirdId = "10000000-0000-4000-8000-000000000003";

describe("pagination cursors", () => {
	it("round-trips a cursor through encoding and decoding", () => {
		const cursor = {
			sortValue: new Date("2027-01-15T18:00:00.000Z"),
			id: firstId,
		};

		const encoded = encodeCursor(cursor);

		expect(encoded).not.toContain(cursor.sortValue.toISOString());
		expect(decodeCursor(encoded)).toEqual(cursor);
	});

	it("rejects a malformed cursor", () => {
		expect(() => decodeCursor("not-a-valid-cursor")).toThrow(BadRequestError);
		expect(() => decodeCursor("not-a-valid-cursor")).toThrow(
			"Invalid pagination cursor.",
		);
	});

	it("rejects a decoded cursor with an invalid payload", () => {
		const invalidPayload = Buffer.from(
			JSON.stringify({
				version: 2,
				sortValue: "2027-01-15T18:00:00.000Z",
				id: firstId,
			}),
			"utf8",
		).toString("base64url");

		expect(() => decodeCursor(invalidPayload)).toThrow(BadRequestError);
		expect(() => decodeCursor(invalidPayload)).toThrow(
			"Invalid pagination cursor.",
		);
	});
});

describe("buildPaginatedResponse", () => {
	const rows = [
		{
			id: firstId,
			createdAt: new Date("2027-01-01T00:00:00.000Z"),
			value: "first",
		},
		{
			id: secondId,
			createdAt: new Date("2027-01-02T00:00:00.000Z"),
			value: "second",
		},
		{
			id: thirdId,
			createdAt: new Date("2027-01-03T00:00:00.000Z"),
			value: "third",
		},
	];

	it("returns only the requested page and builds a cursor from its last row", () => {
		const mapItem = vi.fn((row: (typeof rows)[number]) => row.value);
		const getCursor = vi.fn((row: (typeof rows)[number]) => ({
			sortValue: row.createdAt,
			id: row.id,
		}));

		const page = buildPaginatedResponse(rows, 2, mapItem, getCursor);

		expect(page.items).toEqual(["first", "second"]);
		expect(page.nextCursor).toEqual(expect.any(String));
		expect(decodeCursor(page.nextCursor!)).toEqual({
			sortValue: rows[1].createdAt,
			id: secondId,
		});
		expect(mapItem).toHaveBeenCalledTimes(2);
		expect(getCursor).toHaveBeenCalledOnce();
		expect(getCursor).toHaveBeenCalledWith(rows[1]);
	});

	it("returns no next cursor when there is no extra row", () => {
		const page = buildPaginatedResponse(
			rows.slice(0, 2),
			2,
			(row) => row.value,
			(row) => ({
				sortValue: row.createdAt,
				id: row.id,
			}),
		);

		expect(page.items).toEqual(["first", "second"]);
		expect(page.nextCursor).toBeNull();
	});

	it("returns an empty page without constructing a cursor", () => {
		const mapItem = vi.fn();
		const getCursor = vi.fn();

		const page = buildPaginatedResponse([], 20, mapItem, getCursor);

		expect(page).toEqual({
			items: [],
			nextCursor: null,
		});
		expect(mapItem).not.toHaveBeenCalled();
		expect(getCursor).not.toHaveBeenCalled();
	});
});

describe("nextPage", () => {
	const items = pgTable("items", {
		id: uuid("id").primaryKey(),
		startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
	});
	const dialect = new PgDialect();
	const render = (condition: SQL | undefined) =>
		condition ? dialect.sqlToQuery(condition) : undefined;
	const cursor = {
		sortValue: new Date("2027-01-15T18:00:00.000Z"),
		id: secondId,
	};

	it("continues a descending list after the cursor, using id as the tie-break", () => {
		const page = nextPage(
			{ sortColumn: items.startsAt, idColumn: items.id, direction: "desc" },
			{ limit: 2, cursor },
		);

		expect(render(page.after)).toEqual({
			sql: '(("items"."starts_at" < $1) or ((("items"."starts_at" = $2) and ("items"."id" < $3))))',
			params: [
				"2027-01-15T18:00:00.000Z",
				"2027-01-15T18:00:00.000Z",
				secondId,
			],
		});
		expect(page.orderBy.map(render).map((query) => query?.sql)).toEqual([
			'"items"."starts_at" desc',
			'"items"."id" desc',
		]);
		expect(page.limit).toBe(3);
	});

	it("continues an ascending list after the cursor, using id as the tie-break", () => {
		const page = nextPage(
			{ sortColumn: items.startsAt, idColumn: items.id, direction: "asc" },
			{ limit: 20, cursor },
		);

		expect(render(page.after)).toEqual({
			sql: '(("items"."starts_at" > $1) or ((("items"."starts_at" = $2) and ("items"."id" > $3))))',
			params: [
				"2027-01-15T18:00:00.000Z",
				"2027-01-15T18:00:00.000Z",
				secondId,
			],
		});
		expect(page.orderBy.map(render).map((query) => query?.sql)).toEqual([
			'"items"."starts_at" asc',
			'"items"."id" asc',
		]);
		expect(page.limit).toBe(21);
	});

	it("starts from the beginning when there is no cursor", () => {
		const page = nextPage(
			{ sortColumn: items.startsAt, idColumn: items.id, direction: "asc" },
			{ limit: 5 },
		);

		expect(page.after).toBeUndefined();
		expect(page.limit).toBe(6);
	});
});

describe("toPaginationInput", () => {
	it("decodes the page cursor from a validated pagination query", () => {
		const cursor = {
			sortValue: new Date("2027-01-15T18:00:00.000Z"),
			id: thirdId,
		};

		expect(
			toPaginationInput({ limit: 10, cursor: encodeCursor(cursor) }),
		).toEqual({ limit: 10, cursor });
	});

	it("leaves the cursor out on the first page", () => {
		expect(toPaginationInput({ limit: 10 })).toEqual({ limit: 10 });
	});

	it("rejects a malformed cursor", () => {
		expect(() => toPaginationInput({ limit: 10, cursor: "nope" })).toThrow(
			"Invalid pagination cursor.",
		);
	});
});
