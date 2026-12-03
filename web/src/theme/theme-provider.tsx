import {
	createContext,
	useContext,
	useEffect,
	useState,
	type ReactNode,
} from "react";

export type ThemePreference = "light" | "dark" | "system";

// Also read by the inline script in index.html, which sets the class before
// React loads so a dark device doesn't flash light.
const STORAGE_KEY = "tomowa.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function readPreference(): ThemePreference {
	const stored = localStorage.getItem(STORAGE_KEY);
	return stored === "light" || stored === "dark" ? stored : "system";
}

interface ThemeContextValue {
	preference: ThemePreference;
	/** Stored on this device. "system" follows the OS setting. */
	setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Light or dark mode: follows the system by default, with a per-device
 * override. Applies the `dark` class on <html> that the tokens in index.css
 * key off.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
	const [preference, setPreferenceState] = useState(readPreference);

	useEffect(() => {
		const media = window.matchMedia(DARK_QUERY);
		const apply = () =>
			document.documentElement.classList.toggle(
				"dark",
				preference === "dark" || (preference === "system" && media.matches),
			);

		apply();
		if (preference !== "system") return;
		media.addEventListener("change", apply);
		return () => media.removeEventListener("change", apply);
	}, [preference]);

	const setPreference = (next: ThemePreference) => {
		if (next === "system") localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, next);
		setPreferenceState(next);
	};

	return (
		<ThemeContext.Provider value={{ preference, setPreference }}>
			{children}
		</ThemeContext.Provider>
	);
}

export function useTheme() {
	const value = useContext(ThemeContext);
	if (!value) throw new Error("useTheme must be used inside <ThemeProvider>.");
	return value;
}
