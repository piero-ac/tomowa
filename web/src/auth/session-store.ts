import {
	clearStoredSession,
	loadSession,
	storeSession,
	type Session,
} from "./session-storage";

export type SessionStore = ReturnType<typeof createSessionStore>;

/**
 * The signed-in session, kept in memory and in local storage so it survives a
 * reload. Plain (non-React) so the API client can read the token and clear it
 * on a 401; React reads it through useAuth().
 */
export function createSessionStore() {
	let session = loadSession();
	const listeners = new Set<() => void>();
	const notify = () => listeners.forEach((listener) => listener());

	return {
		get: () => session,
		signIn(next: Session) {
			storeSession(next);
			session = next;
			notify();
		},
		signOut() {
			if (session === null) return;
			clearStoredSession();
			session = null;
			notify();
		},
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}
