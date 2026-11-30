/**
 * The Openings calculation: pure, with no database access (ADR-0006).
 * Used by `GET /availabilities/:availabilityId/openings` and by `propose`.
 */
export {
	isOpening,
	openings,
	OPENINGS_HORIZON_DAYS,
	type CommitmentRange,
	type DurationOpenings,
	type OpeningsInput,
	type OpeningsWindow,
} from "./openings.js";
