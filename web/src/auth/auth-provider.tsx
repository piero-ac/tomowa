import {
	createContext,
	useContext,
	useSyncExternalStore,
	type ReactNode,
} from "react";

import type { SessionStore } from "./session-store";

const AuthContext = createContext<SessionStore | null>(null);

export function AuthProvider({
	store,
	children,
}: {
	store: SessionStore;
	children: ReactNode;
}) {
	return <AuthContext.Provider value={store}>{children}</AuthContext.Provider>;
}

/** The signed-in session (or null), plus signIn and signOut. */
export function useAuth() {
	const store = useContext(AuthContext);
	if (!store) throw new Error("useAuth must be used inside <AuthProvider>.");

	const session = useSyncExternalStore(store.subscribe, store.get);
	return { session, signIn: store.signIn, signOut: store.signOut };
}
