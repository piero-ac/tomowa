import { z } from "zod";
import { tryParseUrl } from "../lib/url.js";
import { QUARTER_HOUR_MS } from "../lib/time.js";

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

		startsAt: z.iso
			.datetime()
			.transform((value) => new Date(value))
			.refine(
				(date) => date.getTime() % QUARTER_HOUR_MS === 0,
				"Start time must be on a quarter hour (:00, :15, :30 or :45) with no seconds",
			),

		durationMinutes: z
			.number()
			.int("Duration must be an integer")
			.multipleOf(15, "Duration must be a multiple of 15 minutes")
			.min(15, "Duration must be at least 15 minutes")
			.max(120, "Duration cannot exceed 120 minutes"),

		meetingLink: meetingLinkSchema,

		imageKey: z.string().trim().min(1).max(500).nullable().optional(),

		description: z.string().trim().min(1, "Description is required").max(1000),
	})
	.strict();

export const updateSessionSchema = createSessionSchema
	.partial()
	.refine((data) => Object.keys(data).length > 0, {
		message: "At least one field must be provided",
	});

export type CreateSessionBody = z.infer<typeof createSessionSchema>;
export type UpdateSessionBody = z.infer<typeof updateSessionSchema>;
