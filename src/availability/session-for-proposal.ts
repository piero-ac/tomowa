import type { InsertSession, SelectAvailability } from "../db/schema.js";
import { sessionEndsAt } from "../lib/session-time.js";

interface ApprovedProposalTime {
	proposedStartsAt: Date;
	proposedDurationMinutes: number;
}

/**
 * The booked Session an approved proposal becomes (ADR-0006, ADR-0007): the
 * Availability's Owner, languages, Meeting Link and description, a title
 * named after its Target Language, the proposed start and duration, and the
 * link back to the Availability that keeps it unlisted. Pure; the Scheduling
 * module checks Commitments against it and saves it (ADR-0004).
 */
export function sessionForApprovedProposal(
	availability: SelectAvailability,
	proposal: ApprovedProposalTime,
): InsertSession & { startsAt: Date; endsAt: Date } {
	const startsAt = proposal.proposedStartsAt;
	const durationMinutes = proposal.proposedDurationMinutes;

	return {
		ownerId: availability.ownerId,
		title: `${availability.targetLanguage} practice`,
		targetLanguage: availability.targetLanguage,
		helpLanguage: availability.helpLanguage,
		startsAt,
		durationMinutes,
		endsAt: sessionEndsAt(startsAt, durationMinutes),
		status: "booked",
		meetingLink: availability.meetingLink,
		imageKey: null,
		description: availability.description,
		availabilityId: availability.id,
	};
}
