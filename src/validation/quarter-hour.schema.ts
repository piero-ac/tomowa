import { z } from "zod";
import { QUARTER_HOUR_MS } from "../lib/time.js";

/**
 * Sessions and proposals start and last in quarter hours (ADR-0005).
 * The database enforces the same rule for Active Sessions.
 */
export const quarterHourStartsAtSchema = z.iso
	.datetime()
	.transform((value) => new Date(value))
	.refine(
		(date) => date.getTime() % QUARTER_HOUR_MS === 0,
		"Start time must be on a quarter hour (:00, :15, :30 or :45) with no seconds",
	);

export const quarterHourDurationSchema = z
	.number()
	.int("Duration must be an integer")
	.multipleOf(15, "Duration must be a multiple of 15 minutes")
	.min(15, "Duration must be at least 15 minutes")
	.max(120, "Duration cannot exceed 120 minutes");
