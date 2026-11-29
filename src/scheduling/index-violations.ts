import { isPostgresUniqueViolation } from "../db/postgres-error.js";
import { ConflictError } from "../errors/index.js";
import { schedulingMessages } from "./messages.js";

// Partial unique indexes are the final guard (ADR-0003). Each one maps to a
// domain message here, so nothing outside Scheduling needs index names.
const indexViolationMessages: Record<string, string> = {
	sessions_owner_active_start_unique_idx:
		schedulingMessages.activeSessionAtStartTime,
	session_requests_one_approved_idx: schedulingMessages.sessionAlreadyApproved,
	session_requests_one_active_per_user_idx:
		schedulingMessages.activeRequestExists,
};

export function translateIndexViolation(error: unknown): unknown {
	for (const [indexName, message] of Object.entries(indexViolationMessages)) {
		if (isPostgresUniqueViolation(error, indexName)) {
			return new ConflictError(message);
		}
	}

	return error;
}
