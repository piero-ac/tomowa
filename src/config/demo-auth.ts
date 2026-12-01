import { personaEmails } from "./demo-personas.js";
import { env } from "./env.js";
import type { Persona } from "../validation/demo-login.schema.js";

interface DemoAccount {
	email: string;
	password: string | undefined;
}

const demoAccounts = {
	owner: {
		email: personaEmails.owner,
		password: env.DEMO_OWNER_PASSWORD,
	},
	requester: {
		email: personaEmails.requester,
		password: env.DEMO_REQUESTER_PASSWORD,
	},
	other: {
		email: personaEmails.other,
		password: env.DEMO_OTHER_PASSWORD,
	},
} satisfies Record<Persona, DemoAccount>;

export function getDemoAccount(persona: Persona) {
	const account = demoAccounts[persona];

	if (!account.password) {
		throw new Error("Demo access is enabled without complete credentials.");
	}

	return {
		email: account.email,
		password: account.password,
	};
}
