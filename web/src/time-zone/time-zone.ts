/**
 * Time zones and formatting instants in them. Every time in the app is shown
 * in the viewer's time zone (see `useViewerTimeZone`); pass that zone here.
 * Instants are ISO strings from the API (UTC) or Dates.
 */

type Instant = string | Date;

const toDate = (instant: Instant) =>
	typeof instant === "string" ? new Date(instant) : instant;

/** The browser's IANA time zone, e.g. "America/Lima". */
export function browserTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The zone's offset from UTC at an instant in minutes, e.g. −300 for Lima. */
export function utcOffsetMinutes(timeZone: string, at: Instant = new Date()) {
	const offset = new Intl.DateTimeFormat("en-US", {
		timeZone,
		timeZoneName: "longOffset",
	})
		.formatToParts(toDate(at))
		.find((part) => part.type === "timeZoneName")?.value;

	// "GMT", "GMT+09:00", "GMT-05:00", "GMT+05:30"
	const match = offset?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
	if (!match) return 0;
	const [, sign, hours, minutes] = match;
	return (sign === "-" ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
}

/** The zone's offset from UTC at an instant, e.g. "UTC−5", "UTC+5:30", "UTC+0". */
export function utcOffsetLabel(timeZone: string, at: Instant = new Date()) {
	const offset = utcOffsetMinutes(timeZone, at);
	const hours = Math.floor(Math.abs(offset) / 60);
	const minutes = Math.abs(offset) % 60;
	return `UTC${offset < 0 ? "−" : "+"}${hours}${minutes === 0 ? "" : `:${String(minutes).padStart(2, "0")}`}`;
}

/** The place part of an IANA name: "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function timeZoneCity(timeZone: string) {
	return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}

/** The header's label for a zone, e.g. "Lima · UTC−5". */
export function timeZoneLabel(timeZone: string, at: Instant = new Date()) {
	const city = timeZoneCity(timeZone);
	return city === "UTC" ? city : `${city} · ${utcOffsetLabel(timeZone, at)}`;
}

/** Every IANA time zone the browser knows, plus the browser's own zone. */
export function allTimeZones(): string[] {
	const zones = Intl.supportedValuesOf("timeZone");
	const own = browserTimeZone();
	return zones.includes(own) ? zones : [...zones, own].sort();
}

/** Formats an instant in a time zone with any Intl options. */
export function formatInstant(
	instant: Instant,
	timeZone: string,
	options: Intl.DateTimeFormatOptions,
) {
	return new Intl.DateTimeFormat("en-US", { timeZone, ...options }).format(
		toDate(instant),
	);
}

/** The local time, as in the design: "8:00 pm". */
export function formatTime(instant: Instant, timeZone: string) {
	return formatInstant(instant, timeZone, {
		hour: "numeric",
		minute: "2-digit",
	}).toLowerCase();
}

/** The local date, e.g. "Wed, Dec 2". */
export function formatDate(instant: Instant, timeZone: string) {
	return formatInstant(instant, timeZone, {
		weekday: "short",
		month: "short",
		day: "numeric",
	});
}

/**
 * The local calendar day of an instant as "YYYY-MM-DD", for grouping
 * instants by day in the viewer's zone.
 */
export function localDate(instant: Instant, timeZone: string) {
	return formatInstant(instant, timeZone, {
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$1-$2");
}
