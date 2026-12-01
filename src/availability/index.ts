/**
 * The Availability module: owns what an Availability means (ADR-0007). It
 * is the only place that writes Availabilities and their weekly windows,
 * it loads an Availability for the Openings calculation, and it says what
 * Session an approved proposal becomes. Like
 * Scheduling, it sits outside the controller → service → repository
 * layering and owns its transactions.
 */
export { create } from "./create.js";
export { update } from "./update.js";
export { remove } from "./remove.js";
export {
	loadForOpenings,
	type AvailabilityForOpenings,
} from "./load-for-openings.js";
export { sessionForApprovedProposal } from "./session-for-proposal.js";
export { availabilityMessages } from "./messages.js";
