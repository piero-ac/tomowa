import { z } from "zod";
import { tryParseUrl } from "../lib/url.js";
import {
	quarterHourDurationSchema,
	quarterHourStartsAtSchema,
} from "./quarter-hour.schema.js";

export const meetingLinkSchema = z.url("Meeting link must be a valid URL").pipe(
	z.string().refine((value) => {
		const protocol = tryParseUrl(value)?.protocol;
		return protocol === "https:" || protocol === "http:";
	}, "Meeting link must use HTTP or HTTPS"),
);

export const sessionIdSchema = z.object({
	sessionId: z.uuid(),
});

export const createSessionSchema = z
	.object({
		title: z.string().trim().min(1, "Title is required").max(100),

		targetLanguage: z
			.string()
			.trim()
			.min(1, "Target language is required")
			.max(50),

		helpLanguage: z.string().trim().min(1, "Help language is required").max(50),

		startsAt: quarterHourStartsAtSchema,

		durationMinutes: quarterHourDurationSchema,

		imageKey: z.string().trim().min(1).max(500).nullable().optional(),

		description: z.string().trim().min(1, "Description is required").max(1000),
	})
	.strict();

// Publishing takes no Meeting Link: the Owner adds one once the Session is
// booked, and clears it with `null` (ADR-0009).
export const updateSessionSchema = createSessionSchema
	.extend({ meetingLink: meetingLinkSchema.nullable() })
	.partial()
	.refine((data) => Object.keys(data).length > 0, {
		message: "At least one field must be provided",
	});
