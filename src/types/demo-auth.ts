import type { Persona } from "../validation/demo-login.schema.js";

export interface DemoLoginResponse {
	role: Persona;
	accessToken: string;
	expiresAt: number;
}
