import { type Request, type Response, type NextFunction } from "express";
import { AppError } from "../errors/AppError.js";

type HttpError = Error & {
	status?: number;
};

/**
 * Expected client errors (4xx) are part of normal API traffic, so only
 * unexpected and server-side errors get a stack trace in the console.
 */
function isClientError(err: HttpError) {
	if (err instanceof AppError) {
		return err.statusCode < 500;
	}

	return (
		typeof err.status === "number" && err.status >= 400 && err.status < 500
	);
}

export function logErrors(
	err: HttpError,
	req: Request,
	res: Response,
	next: NextFunction,
) {
	if (!isClientError(err)) {
		console.error(err.stack);
	}

	next(err);
}
