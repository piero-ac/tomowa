/** A Commitment's time (ADR-0005): a half-open instant range `[startsAt, endsAt)`. */
export interface CommitmentRange {
	startsAt: Date;
	endsAt: Date;
}
