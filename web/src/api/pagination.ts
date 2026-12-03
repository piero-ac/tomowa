/** The largest page the API's cursor-paginated lists return (`limit`). */
export const MAX_PAGE_SIZE = 50;

/**
 * Every item of a cursor-paginated list: fetches pages of `MAX_PAGE_SIZE`,
 * following `nextCursor` until it is null.
 *
 *   fetchAllPages(async (query) =>
 *     unwrap(await api.GET("/api/me/sessions-booked", { params: { query } })),
 *   )
 */
export async function fetchAllPages<T>(
	fetchPage: (query: {
		limit: number;
		cursor?: string;
	}) => Promise<{ items: T[]; nextCursor: string | null }>,
): Promise<T[]> {
	const items: T[] = [];
	let cursor: string | undefined;
	do {
		const page = await fetchPage({
			limit: MAX_PAGE_SIZE,
			...(cursor && { cursor }),
		});
		items.push(...page.items);
		cursor = page.nextCursor ?? undefined;
	} while (cursor);
	return items;
}
