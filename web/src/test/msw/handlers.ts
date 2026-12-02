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

	// The nav badge asks for this on every signed-in screen. Nothing to review.
	http.get("/api/me/requests-to-review", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], total: 0 });
	}),

	// The viewer's own Session Requests, for Sessions → Requests ("Sent by
	// you") and Find's Open sessions. No requests sent.
	http.get("/api/me/session-requests", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),

	// Answers with the Persona's fixture Profile updated by the body (not
	// remembered: a later GET returns the fixture again).
	http.patch("/api/me/profile", async ({ request, response }) => {
		const persona = personaForRequest(request);
		if (!persona) return response(401).json(unauthorized);
		const changes = await request.json();
		return response(200).json({
			...profiles[persona],
			...changes,
			username:
				changes.username === undefined
					? profiles[persona].username
					: (changes.username?.toLowerCase() ?? null),
			updatedAt: new Date().toISOString(),
		});
	}),

	// Find's People tab calls this on every visit; tests that need Owners
	// override it.
	http.get("/api/owners", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),

	// No Availabilities yet (the first-time state).
	http.get("/api/me/availabilities", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),

	// Find's Open sessions tab: no published Sessions. Tests that need some
	// override it.
	http.get("/api/sessions", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),

	// Sessions → Upcoming: no Bookings and no Sessions created.
	http.get("/api/me/sessions-booked", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),
	http.get("/api/me/sessions-created", ({ request, response }) => {
		if (!personaForRequest(request)) return response(401).json(unauthorized);
		return response(200).json({ items: [], nextCursor: null });
	}),
];
