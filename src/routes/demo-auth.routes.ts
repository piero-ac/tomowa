import express from "express";

import * as demoAuthController from "../controllers/demo-auth.controller.js";
import { env } from "../config/env.js";
import { createDemoLoginRateLimiter } from "../config/rate-limit.js";

const router = express.Router();

router.post(
	"/login",
	createDemoLoginRateLimiter({ limit: env.DEMO_LOGIN_RATE_LIMIT_MAX }),
	demoAuthController.loginDemoUser,
);

export default router;
