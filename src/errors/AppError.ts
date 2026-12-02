/**
 * Stable, machine-readable reasons a client can react to without matching
 * the message. Only errors a client needs to tell apart get one.
 */
export type ErrorCode = "not_an_opening";

export class AppError extends Error {
	constructor(
		message: string,
		public readonly statusCode: number,
		public readonly errors?: unknown,
		public readonly code?: ErrorCode,
	) {
		super(message);
		this.name = new.target.name;
	}
}
