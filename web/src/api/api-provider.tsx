import { createContext, useContext, type ReactNode } from "react";

import type { ApiClient } from "./client";

const ApiContext = createContext<ApiClient | null>(null);

export function ApiProvider({
	client,
	children,
}: {
	client: ApiClient;
	children: ReactNode;
}) {
	return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

/** The typed API client. Use it inside TanStack Query hooks. */
export function useApi() {
	const client = useContext(ApiContext);
	if (!client) throw new Error("useApi must be used inside <ApiProvider>.");
	return client;
}
