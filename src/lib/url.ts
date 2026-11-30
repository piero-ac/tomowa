/**
 * Parses a URL without throwing. Zod 4 still runs `.refine` checks after a
 * failed `z.url()`, so refinements must never call `new URL()` directly.
 */
export function tryParseUrl(value: string): URL | null {
	try {
		return new URL(value);
	} catch {
		return null;
	}
}
