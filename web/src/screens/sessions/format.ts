// Local display helpers for Sessions. Swap for the shared time-zone helpers
// (#70) once they land.

import { useMyProfile } from "@/api/queries/me";

/** The viewer's Profile time zone, or the browser's while they have none. */
export function useViewerTimeZone() {
	const profile = useMyProfile();
	return (
		profile.data?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
	);
}

/** "Fri, Jan 11 · 7:00 AM – 7:30 AM" in the given time zone. */
export function formatTimeRange(
	startsAt: string,
	durationMinutes: number,
	timeZone: string,
) {
	const start = new Date(startsAt);
	const end = new Date(start.getTime() + durationMinutes * 60_000);
	const day = new Intl.DateTimeFormat("en-US", {
		timeZone,
		weekday: "short",
		month: "short",
		day: "numeric",
	});
	const time = new Intl.DateTimeFormat("en-US", {
		timeZone,
		hour: "numeric",
		minute: "2-digit",
	});
	return `${day.format(start)} · ${time.format(start)} – ${time.format(end)}`;
}

/** "日本語 · help in Español" */
export function formatLanguages(targetLanguage: string, helpLanguage: string) {
	return `${targetLanguage} · help in ${helpLanguage}`;
}

/** "Lucía Flores" → "LF" */
export function initials(name: string) {
	return name
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");
}

/** A Profile's display name, falling back to its username. */
export function profileName(profile: {
	displayName: string | null;
	username: string | null;
}) {
	return profile.displayName ?? profile.username ?? "Someone";
}
