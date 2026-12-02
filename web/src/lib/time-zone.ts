/** The city part of an IANA time zone: "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function placeOf(timeZone: string) {
	return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}

/** The zone's current UTC offset, as in the design: "UTC+9", "UTC−5", "UTC+5:30". */
export function utcOffsetOf(timeZone: string, at = new Date()) {
	const part = new Intl.DateTimeFormat("en-US", {
		timeZone,
		timeZoneName: "shortOffset",
	})
		.formatToParts(at)
		.find((item) => item.type === "timeZoneName")?.value;

	return (part ?? "GMT").replace("GMT", "UTC").replace("-", "−");
}
