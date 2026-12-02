/** Up to two initials for an avatar: "Akari Tanaka" → "AT", "sam" → "S". */
export function initialsOf(name: string) {
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((word) => word[0]!.toUpperCase())
		.join("");
}

const weekdayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** ISO weekdays (1 is Monday) as "Mon · Wed · Sat", Monday first, no repeats. */
export function formatWeekdays(weekdays: number[]) {
	return [...new Set(weekdays)]
		.sort((a, b) => a - b)
		.map((weekday) => weekdayNames[weekday - 1])
		.join(" · ");
}
