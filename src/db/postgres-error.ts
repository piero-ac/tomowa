const UNIQUE_VIOLATION_CODE = "23505";
const EXCLUSION_VIOLATION_CODE = "23P01";

interface ErrorLike {
	code?: unknown;
	constraint_name?: unknown;
	cause?: unknown;
}

export function isPostgresUniqueViolation(
	error: unknown,
	constraintName: string,
): boolean {
	return hasPostgresViolation(error, UNIQUE_VIOLATION_CODE, constraintName);
}

export function isPostgresExclusionViolation(
	error: unknown,
	constraintName: string,
): boolean {
	return hasPostgresViolation(error, EXCLUSION_VIOLATION_CODE, constraintName);
}

/** Walks the `cause` chain, since Drizzle wraps the PostgreSQL error. */
function hasPostgresViolation(
	error: unknown,
	code: string,
	constraintName: string,
): boolean {
	let currentError: unknown = error;
	const visitedErrors = new Set<object>();

	while (
		typeof currentError === "object" &&
		currentError !== null &&
		!visitedErrors.has(currentError)
	) {
		visitedErrors.add(currentError);

		const errorLike = currentError as ErrorLike;

		if (
			errorLike.code === code &&
			errorLike.constraint_name === constraintName
		) {
			return true;
		}

		currentError = errorLike.cause;
	}

	return false;
}
