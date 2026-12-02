import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";

import type { ApiSchemas } from "@/api/client";
import { App } from "@/app/app";
import { routes } from "@/app/routes";
import { storeSession } from "@/auth/session-storage";

import { tokenFor } from "./fixtures/personas";
import { TEST_API_BASE_URL } from "./msw/http";
import { server } from "./msw/server";

type Persona = ApiSchemas["DemoRole"];

interface RenderAppOptions {
	/** The URL to open, e.g. "/find" or "/owners/123". Defaults to "/". */
	route?: string;
	/** Start signed in as this Persona (as if they had signed in earlier). */
	as?: Persona;
}

/**
 * Renders the whole app (real routes, Query client, providers) at a route,
 * talking to the MSW handlers in ./msw. Returns a userEvent instance, the
 * requests the app sent (clones, so bodies can be read), and the current path.
 */
export function renderApp({ route = "/", as }: RenderAppOptions = {}) {
	if (as) {
		storeSession({
			role: as,
			accessToken: tokenFor(as),
			expiresAt: Math.floor(Date.now() / 1000) + 3600,
		});
	}

	const requests: Request[] = [];
	const onRequest = ({ request }: { request: Request }) => {
		requests.push(request.clone());
	};
	server.events.on("request:start", onRequest);

	const router = createMemoryRouter(routes, { initialEntries: [route] });
	const user = userEvent.setup();
	const result = render(<App router={router} apiBaseUrl={TEST_API_BASE_URL} />);

	return {
		...result,
		user,
		requests,
		currentPath: () => router.state.location.pathname,
		unmount: () => {
			server.events.removeListener("request:start", onRequest);
			result.unmount();
		},
	};
}
