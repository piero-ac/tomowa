import { formatDate, formatTime } from "@/time-zone/time-zone";

/** "Fri, Jan 11 · 7:00 am – 7:30 am" in the given time zone. */
export function formatTimeRange(
	startsAt: string,
	durationMinutes: number,
	timeZone: string,
) {
	const start = new Date(startsAt);
	const end = new Date(start.getTime() + durationMinutes * 60_000);
	return `${formatDate(start, timeZone)} · ${formatTime(start, timeZone)} – ${formatTime(end, timeZone)}`;
}

/** "日本語 · help in Español" */
export function formatLanguages(targetLanguage: string, helpLanguage: string) {
	return `${targetLanguage} · help in ${helpLanguage}`;
}

/** A Profile's display name, falling back to its username. */
export function profileName(profile: {
	displayName: string | null;
	username: string | null;
}) {
	return profile.displayName ?? profile.username ?? "Someone";
}
