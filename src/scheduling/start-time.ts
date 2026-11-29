import { BadRequestError } from "../errors/index.js";

/** publish, and update when the start time changes. */
export function assertStartsInFuture(startsAt: Date, now = new Date()) {
	if (startsAt <= now) {
		throw new BadRequestError("Session must start in the future.");
	}
}
