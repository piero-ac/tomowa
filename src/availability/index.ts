/**
 * The Availability module: the only place that writes Availabilities and
 * their weekly windows. These are not Session or Session Request writes, so
 * ADR-0004 does not route them through Scheduling.
 */
export { create } from "./create.js";
export { update } from "./update.js";
export { remove } from "./remove.js";
export { availabilityMessages } from "./messages.js";
