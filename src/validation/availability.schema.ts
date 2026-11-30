import { z } from "zod";

import { paginationQuerySchema } from "./pagination.schema.js";
import { meetingLinkSchema } from "./session.schema.js";

export const ALLOWED_DURATIONS = [30, 45, 60, 90] as const;
export const DEFAULT_ALLOWED_DURATIONS = [30, 60];
export const DEFAULT_MINIMUM_NOTICE_HOURS = 12;
const MINUTES_PER_DAY = 24 * 60;

export const availabilityIdSchema = z.object({
	availabilityId: z.uuid(),
});

/** A local wall-clock time "HH:MM" as minutes after midnight. "24:00" is the end of the day. */
const localTimeSchema = z
	.string()
	.regex(/^\d{2}:\d{2}$/, "Time must use the HH:MM format")
	.transform((value) => {
		const [hours, minutes] = value.split(":").map(Number) as [number, number];
		return { hours, minutes, total: hours * 60 + minutes };
	})
	.refine(
		({ hours, minutes, total }) =>
			hours <= 24 && minutes < 60 && total <= MINUTES_PER_DAY,
		"Time must be between 00:00 and 24:00",
	)
	.refine(
		({ minutes }) => minutes % 15 === 0,
		"Time must be on a quarter hour (:00, :15, :30 or :45)",
	)
	.transform(({ total }) => total);

const windowSchema = z
	.object({
		weekday: z
			.number()
			.int("Weekday must be an integer")
			.min(1, "Weekday must be 1 (Monday) to 7 (Sunday)")
			.max(7, "Weekday must be 1 (Monday) to 7 (Sunday)"),
		startTime: localTimeSchema,
		endTime: localTimeSchema,
	})
	.strict()
	.transform(({ weekday, startTime, endTime }) => ({
		weekday,
		startMinute: startTime,
		endMinute: endTime,
	}))
	.refine(
		(window) => window.startMinute < window.endMinute,
		"A window must start before it ends and cannot cross midnight",
	);

const windowsSchema = z
	.array(windowSchema)
	.min(1, "At least one window is required")
	.max(50, "No more than 50 windows are allowed")
	.superRefine((windows, context) => {
		for (const [index, window] of windows.entries()) {
			const clashes = windows
				.slice(0, index)
				.some(
					(earlier) =>
						earlier.weekday === window.weekday &&
						earlier.startMinute < window.endMinute &&
						window.startMinute < earlier.endMinute,
				);

			if (clashes) {
				context.addIssue({
					code: "custom",
					message: "Windows on the same weekday must not overlap",
					path: [index],
				});
			}
		}
	});

const allowedDurationsSchema = z
	.array(
		z
			.number()
			.refine(
				(value) => (ALLOWED_DURATIONS as readonly number[]).includes(value),
				"Durations must be 30, 45, 60 or 90 minutes",
			),
	)
	.min(1, "At least one duration is required")
	.refine(
		(values) => new Set(values).size === values.length,
		"Durations must not repeat",
	)
	.transform((values) => [...values].sort((a, b) => a - b));

const minimumNoticeHoursSchema = z
	.number()
	.int("Minimum notice must be a whole number of hours")
	.min(0, "Minimum notice cannot be negative")
	.max(168, "Minimum notice cannot exceed 168 hours");

const availabilityFields = {
	targetLanguage: z
		.string()
		.trim()
		.min(1, "Target language is required")
		.max(50),
	helpLanguage: z.string().trim().min(1, "Help language is required").max(50),
	meetingLink: meetingLinkSchema,
	description: z.string().trim().min(1, "Description is required").max(1000),
	allowedDurations: allowedDurationsSchema,
	minimumNoticeHours: minimumNoticeHoursSchema,
	windows: windowsSchema,
};

export const createAvailabilitySchema = z
	.object({
		...availabilityFields,
		allowedDurations: allowedDurationsSchema.default(DEFAULT_ALLOWED_DURATIONS),
		minimumNoticeHours: minimumNoticeHoursSchema.default(
			DEFAULT_MINIMUM_NOTICE_HOURS,
		),
	})
	.strict();

export const updateAvailabilitySchema = z
	.object(availabilityFields)
	.partial()
	.strict()
	.refine((data) => Object.keys(data).length > 0, {
		message: "At least one field must be provided",
	});

const languageFilterSchema = z.string().trim().min(1).max(50).optional();

export const browseAvailabilitiesQuerySchema = paginationQuerySchema.extend({
	targetLanguage: languageFilterSchema,
	helpLanguage: languageFilterSchema,
});

export type CreateAvailabilityBody = z.infer<typeof createAvailabilitySchema>;
export type UpdateAvailabilityBody = z.infer<typeof updateAvailabilitySchema>;
