/**
 * Up to two initials for an avatar: "Akari Tanaka" → "AT", "sam" → "S",
 * "" → "?".
 */
export function initialsOf(name: string) {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((word) => word[0]!.toUpperCase())
			.join("") || "?"
	);
}

const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * ISO weekdays (1 is Monday) as "Mon · Wed · Sat" (or with another
 * separator), Monday first, no repeats.
 */
export function formatWeekdays(weekdays: number[], separator = " · ") {
	return [...new Set(weekdays)]
		.sort((a, b) => a - b)
		.map((weekday) => weekdayNames[weekday - 1])
		.join(separator);
}

/** A person's name as shown: display name, else username. */
export function nameOf(profile: {
	displayName: string | null;
	username: string | null;
}) {
	return profile.displayName ?? profile.username ?? "Tomowa member";
}

/** The first word of a person's name, for copy like "Note to Akari". */
export function firstNameOf(profile: {
	displayName: string | null;
	username: string | null;
}) {
	return nameOf(profile).split(/\s+/)[0]!;
}
