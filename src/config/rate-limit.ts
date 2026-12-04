import { rateLimit } from "express-rate-limit";

interface ApiRateLimiterOptions {
	windowMs: number;
	limit: number;
}

export function createApiRateLimiter(options: ApiRateLimiterOptions) {
	return rateLimit({
		windowMs: options.windowMs,
		limit: options.limit,
		identifier: "api",
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: {
			message: "Too many requests. Please try again later.",
		},
	});
}

/** Demo logins per client every 15 minutes; 10 unless configured. */
export function createDemoLoginRateLimiter({ limit = 10 } = {}) {
	return rateLimit({
		windowMs: 15 * 60_000,
		limit,
		identifier: "demo-login",
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: {
			message: "Too many demo login attempts. Please try again later.",
		},
	});
}
