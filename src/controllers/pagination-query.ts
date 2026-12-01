import type { Request } from "express";

import { toPaginationInput } from "../lib/pagination.js";
import type { PaginationInput } from "../types/pagination.js";
import { paginationQuerySchema } from "../validation/pagination.schema.js";
import { parseInput } from "../validation/parse-input.js";

/** The `limit` and `cursor` query parameters as repository input, or 400. */
export function parsePaginationQuery(req: Request): PaginationInput {
	return toPaginationInput(
		parseInput(paginationQuerySchema, req.query, "Invalid query parameters."),
	);
}
