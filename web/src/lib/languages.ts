/**
 * The languages the design offers in pickers. The API stores languages as
 * free text, so a picker also offers any other value already saved.
 */
export const languages = [
	"Español",
	"English",
	"日本語",
	"Français",
	"Português",
	"Deutsch",
	"한국어",
	"中文",
] as const;

/** `languages` plus any saved values not in it, without duplicates or blanks. */
export function languageOptions(...saved: (string | null | undefined)[]) {
	return [
		...new Set([...languages, ...saved.filter((value) => !!value?.trim())]),
	] as string[];
}
