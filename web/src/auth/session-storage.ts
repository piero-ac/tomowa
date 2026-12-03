import type { ApiSchemas } from "@/api/client";

/** A signed-in Persona: the demo login response. */
export type Session = ApiSchemas["DemoLoginResponse"];

const STORAGE_KEY = "tomowa.session";

export function storeSession(session: Session) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
	localStorage.removeItem(STORAGE_KEY);
}

/** The stored session, or null when there is none or it has expired. */
export function loadSession(now = Date.now()): Session | null {
	const raw = localStorage.getItem(STORAGE_KEY);
	if (!raw) return null;

	try {
		const session = JSON.parse(raw) as Session;
		if (typeof session.accessToken !== "string") return null;
		if (session.expiresAt * 1000 <= now) {
			clearStoredSession();
			return null;
		}
		return session;
	} catch {
		return null;
	}
}
