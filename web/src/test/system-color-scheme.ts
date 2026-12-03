// jsdom has no matchMedia. This stub answers `(prefers-color-scheme: dark)`
// from a value tests control; every other query is false.
type Scheme = "light" | "dark";

let scheme: Scheme = "light";
const listeners = new Set<(event: MediaQueryListEvent) => void>();

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function setSystemColorScheme(next: Scheme) {
	scheme = next;
	for (const listener of listeners) {
		listener({
			matches: next === "dark",
			media: DARK_QUERY,
		} as MediaQueryListEvent);
	}
}

export function resetSystemColorScheme() {
	scheme = "light";
	listeners.clear();
}

window.matchMedia = (query: string) =>
	({
		media: query,
		get matches() {
			return query === DARK_QUERY && scheme === "dark";
		},
		onchange: null,
		addEventListener: (
			_type: string,
			listener: (event: MediaQueryListEvent) => void,
		) => {
			if (query === DARK_QUERY) listeners.add(listener);
		},
		removeEventListener: (
			_type: string,
			listener: (event: MediaQueryListEvent) => void,
		) => {
			listeners.delete(listener);
		},
		dispatchEvent: () => false,
	}) as unknown as MediaQueryList;
