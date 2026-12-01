/**
 * The Availability module: owns what an Availability means (ADR-0007). It
 * is the only place that writes Availabilities and their weekly windows,
 * and it loads an Availability for the Openings calculation. Like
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
export { availabilityMessages } from "./messages.js";
