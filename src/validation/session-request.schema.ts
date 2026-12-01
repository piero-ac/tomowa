import { z } from "zod";
import {
	quarterHourDurationSchema,
	quarterHourStartsAtSchema,
} from "./quarter-hour.schema.js";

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
		startsAt: quarterHourStartsAtSchema,
		durationMinutes: quarterHourDurationSchema,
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
