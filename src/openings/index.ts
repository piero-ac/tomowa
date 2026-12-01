/**
 * The Openings calculation: pure, with no database access (ADR-0006).
 * The Availability module's `loadForOpenings` builds its input, for both
 * `GET /availabilities/:availabilityId/openings` and `propose`.
 */
export {
	isOpening,
	openings,
	OPENINGS_HORIZON_DAYS,
	type DurationOpenings,
	type OpeningsInput,
} from "./openings.js";
