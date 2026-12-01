import type { DemoRole } from "../validation/demo-login.schema.js";

// The one place the Persona emails are written. Demo login, the Demo Baseline
// and the local seed all read them from here. Kept free of env loading so the
// demo reset and seed scripts can import it without the app's full config.
export const personaEmails = {
	owner: "owner@example.test",
	requester: "requester@example.test",
	other: "other@example.test",
} as const satisfies Record<DemoRole, string>;
