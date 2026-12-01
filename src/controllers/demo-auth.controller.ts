import type { Request, Response } from "express";

import * as demoAuthService from "../services/demo-auth.service.js";
import { demoLoginSchema } from "../validation/demo-login.schema.js";
import { parseInput } from "../validation/parse-input.js";

export async function loginDemoUser(req: Request, res: Response) {
	const { role } = parseInput(demoLoginSchema, req.body, "Validation failed.");

	const response = await demoAuthService.loginDemoUser(role);

	res.set("Cache-Control", "no-store");
	res.status(200).json(response);
}
