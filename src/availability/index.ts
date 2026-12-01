/**
 * The Availability module: the only place that writes Availabilities and
 * their weekly windows. Like Scheduling, it sits outside the controller →
 * service → repository layering and owns its transactions (ADR-0007).
 */
export { create } from "./create.js";
export { update } from "./update.js";
export { remove } from "./remove.js";
export { availabilityMessages } from "./messages.js";
