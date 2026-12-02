import createClient from "openapi-fetch";

import type { components, paths } from "./schema.gen";

/** Every schema in openapi.yaml, e.g. `ApiSchemas["Profile"]`. */
export type ApiSchemas = components["schemas"];

export type ApiClient = ReturnType<typeof createApiClient>;

/** A stable reason the API gives for some errors (`ErrorResponse.code`). */
export type ApiErrorCode = NonNullable<ApiSchemas["ErrorResponse"]["code"]>;

/**
 * A non-2xx response, carrying the API's `message`, its `code` when it gives
 * one (e.g. `not_an_opening`) and, for a 400 validation error, its messages
 * per field (`fieldErrors.username`, …).
 */
export class ApiError extends Error {
	readonly status: number;
	readonly fieldErrors: Record<string, string[]>;
	readonly code: ApiErrorCode | undefined;

	constructor(
		status: number,
		message: string,
		fieldErrors: Record<string, string[]> = {},
		code?: ApiErrorCode,
	) {
		super(message);
		this.name = "ApiError";
		this.status = status;
		this.fieldErrors = fieldErrors;
		this.code = code;
	}
}

interface ApiClientOptions {
	baseUrl: string;
	getAccessToken: () => string | undefined;
	/** Called when a request sent with a token comes back 401. */
	onUnauthorized: () => void;
}

/**
 * The typed fetch client for the Tomowa API (paths and bodies come from
 * openapi.yaml). It attaches the access token and reports a 401 so the app
 * can sign out.
 */
export function createApiClient({
	baseUrl,
	getAccessToken,
	onUnauthorized,
}: ApiClientOptions) {
	const client = createClient<paths>({ baseUrl });

	client.use({
		onRequest({ request }) {
			const token = getAccessToken();
			if (token) request.headers.set("Authorization", `Bearer ${token}`);
			return request;
		},
		onResponse({ request, response }) {
			if (response.status === 401 && request.headers.has("Authorization")) {
				onUnauthorized();
			}
			return response;
		},
	});

	return client;
}

/**
 * Returns the data of an openapi-fetch result or throws an ApiError, so it
 * fits TanStack Query's queryFn / mutationFn:
 *
 *   queryFn: async () => unwrap(await api.GET("/api/me/profile"))
 */
export function unwrap<T>(result: {
	data?: T;
	error?: unknown;
	response: Response;
}): T {
	if (result.response.ok) return result.data as T;

	const error = (
		typeof result.error === "object" && result.error !== null
			? result.error
			: {}
	) as Partial<
		ApiSchemas["ValidationErrorResponse"] & ApiSchemas["ErrorResponse"]
	>;

	const message =
		typeof error.message === "string"
			? error.message
			: `Request failed with status ${result.response.status}.`;

	throw new ApiError(
		result.response.status,
		message,
		error.errors?.fieldErrors ?? {},
		error.code,
	);
}
