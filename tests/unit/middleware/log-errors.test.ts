import type { NextFunction, Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AppError } from "../../../src/errors/AppError.js";
import {
	BadRequestError,
	ConflictError,
	NotFoundError,
	ServiceUnavailableError,
} from "../../../src/errors/index.js";
import { logErrors } from "../../../src/middleware/log-errors.js";

function runLogErrors(error: Error) {
	const consoleError = vi
		.spyOn(console, "error")
		.mockImplementation(() => undefined);
	const next = vi.fn() as unknown as NextFunction;

	logErrors(error, {} as Request, {} as Response, next);

	return { consoleError, next };
}

function bodyParserError(type: string, status: number) {
	return Object.assign(new Error(type), { type, status });
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe("logErrors", () => {
	it.each([
		new BadRequestError("Validation failed."),
		new NotFoundError("Route not found."),
		new ConflictError("Session is not open."),
		bodyParserError("entity.parse.failed", 400),
		bodyParserError("entity.too.large", 413),
	])("does not log client error %s", (error) => {
		const { consoleError, next } = runLogErrors(error);

		expect(consoleError).not.toHaveBeenCalled();
		expect(next).toHaveBeenCalledWith(error);
	});

	it.each([
		new Error("Unexpected failure"),
		new ServiceUnavailableError("Demo login is temporarily unavailable."),
		new AppError("Server-side application error", 500),
	])("logs server error %s", (error) => {
		const { consoleError, next } = runLogErrors(error);

		expect(consoleError).toHaveBeenCalledWith(error.stack);
		expect(next).toHaveBeenCalledWith(error);
	});
});
