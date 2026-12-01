import { MINUTE_MS } from "./time.js";

/**
 * When a Session ends. `ends_at` is stored so the database can compare
 * ranges (ADR-0005), and a check constraint requires it to match this.
 */
export function sessionEndsAt(startsAt: Date, durationMinutes: number): Date {
	return new Date(startsAt.getTime() + durationMinutes * MINUTE_MS);
}
