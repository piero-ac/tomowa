import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RouterProvider, type createBrowserRouter } from "react-router";

import { ApiProvider } from "@/api/api-provider";
import { ApiError, createApiClient } from "@/api/client";
import { AuthProvider } from "@/auth/auth-provider";
import { createSessionStore } from "@/auth/session-store";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/theme/theme-provider";

type Router = ReturnType<typeof createBrowserRouter>;

interface AppProps {
	/** A browser router in main.tsx, a memory router in tests. Built from `routes`. */
	router: Router;
	apiBaseUrl: string;
}

function createQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: {
				// Client errors (4xx) won't change on retry.
				retry: (failureCount, error) =>
					!(error instanceof ApiError && error.status < 500) &&
					failureCount < 2,
			},
		},
	});
}

/** The whole app: providers around the router. */
export function App({ router, apiBaseUrl }: AppProps) {
	const [queryClient] = useState(createQueryClient);
	const [sessionStore] = useState(createSessionStore);
	const [apiClient] = useState(() =>
		createApiClient({
			baseUrl: apiBaseUrl,
			getAccessToken: () => sessionStore.get()?.accessToken,
			onUnauthorized: sessionStore.signOut,
		}),
	);

	// Nothing cached for one Persona may leak to the next.
	useEffect(
		() =>
			sessionStore.subscribe(() => {
				if (sessionStore.get() === null) queryClient.clear();
			}),
		[sessionStore, queryClient],
	);

	return (
		<ThemeProvider>
			<QueryClientProvider client={queryClient}>
				<AuthProvider store={sessionStore}>
					<ApiProvider client={apiClient}>
						<RouterProvider router={router} />
					</ApiProvider>
					<Toaster />
				</AuthProvider>
			</QueryClientProvider>
		</ThemeProvider>
	);
}
