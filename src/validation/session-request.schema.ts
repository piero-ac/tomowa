import { z } from "zod";
import { QUARTER_HOUR_MS } from "../lib/time.js";

const messageSchema = z
	.string()
	.trim()
	.min(1, "Message cannot be empty")
	.max(500, "Message cannot exceed 500 characters")
	.nullable()
	.optional();

export const createSessionRequestSchema = z
	.object({
		message: messageSchema,
	})
	.strict()
	.default({});

/**
 * A proposal within an Availability. Off-grid times are refused here (400);
 * whether the time is an Opening is for `propose` to decide (409).
 */
export const createProposalSchema = z
	.object({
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
		message: messageSchema,
	})
	.strict();

export const proposalParamsSchema = z
	.object({
		availabilityId: z.uuid(),
		requestId: z.uuid(),
	})
	.strict();

export const sessionRequestParamsSchema = z
	.object({
		sessionId: z.uuid(),
		requestId: z.uuid(),
	})
	.strict();

export type CreateSessionRequestBody = z.infer<
	typeof createSessionRequestSchema
>;
