import {
	isPostgresExclusionViolation,
	isPostgresUniqueViolation,
} from "../db/postgres-error.js";
import { ConflictError } from "../errors/index.js";
import { schedulingMessages } from "./messages.js";

// Partial unique indexes and the overlap exclusion constraint are the final
// guards (ADR-0003, ADR-0005). Each one maps to a domain message here, so
// nothing outside Scheduling needs constraint or index names.
const uniqueIndexMessages: Record<string, string> = {
	session_requests_one_approved_idx: schedulingMessages.sessionAlreadyApproved,
	session_requests_one_active_per_user_idx:
		schedulingMessages.activeRequestExists,
	sessions_meeting_link_unique_idx: schedulingMessages.meetingLinkUsed,
};

const exclusionConstraintMessages: Record<string, string> = {
	sessions_owner_active_range_excl: schedulingMessages.activeSessionOverlaps,
};

export function translateConstraintViolation(error: unknown): unknown {
	for (const [indexName, message] of Object.entries(uniqueIndexMessages)) {
		if (isPostgresUniqueViolation(error, indexName)) {
			return new ConflictError(message);
		}
	}

	for (const [constraintName, message] of Object.entries(
		exclusionConstraintMessages,
	)) {
		if (isPostgresExclusionViolation(error, constraintName)) {
			return new ConflictError(message);
		}
	}

	return error;
}
