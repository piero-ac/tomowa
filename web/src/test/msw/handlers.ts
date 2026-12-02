import { personaForRequest, profiles, tokenFor } from "../fixtures/personas";
import { http } from "./http";

const unauthorized = { message: "Authentication required." } as const;

// Happy-path handlers every test starts with. A test changes the API for
// itself with `server.use(http.get(...))`; those overrides reset after it.
// Authenticated handlers answer as the Persona whose token was sent and
// return 401 for any other token, like the real API.
export const defaultHandlers = [
	http.post("/api/demo/login", async ({ request, response }) => {
		const { role } = await request.json();
		return response(200).json({
			role,
			accessToken: tokenFor(role),
			expiresAt: Math.floor(Date.now() / 1000) + 3600,
		});
	}),

	http.get("/api/me/profile", ({ request, response }) => {
		const persona = personaForRequest(request);
		if (!persona) return response(401).json(unauthorized);
		return response(200).json(profiles[persona]);
	}),

	// No Availabilities yet (the first-time state).
	http.get("/api/me/availabilities", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),
];
