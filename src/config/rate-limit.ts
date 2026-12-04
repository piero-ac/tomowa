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

/**
 * At most `limit` demo logins per client every 15 minutes. The configured
 * limit and its default live in `DEMO_LOGIN_RATE_LIMIT_MAX` (env.schema.ts).
 */
export function createDemoLoginRateLimiter({ limit }: { limit: number }) {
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
