import type { ApiSchemas } from "@/api/client";

type Persona = ApiSchemas["DemoRole"];
type Profile = ApiSchemas["Profile"];

// One Profile per demo Persona. Tests override fields with `{ ...profiles.owner, ... }`.
export const profiles: Record<Persona, Profile> = {
	owner: {
		userId: "00000000-0000-4000-8000-000000000001",
		displayName: "Akari Tanaka",
		username: "akari",
		bio: "Tokyo designer practising Spanish.",
		avatarKey: null,
		nativeLanguage: "日本語",
		learningLanguage: "Español",
		timezone: "Asia/Tokyo",
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
	},
	requester: {
		userId: "00000000-0000-4000-8000-000000000002",
		displayName: "Lucía Flores",
		username: "lucia",
		bio: "Lima engineer learning Japanese.",
		avatarKey: null,
		nativeLanguage: "Español",
		learningLanguage: "日本語",
		timezone: "America/Lima",
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
	},
	other: {
		userId: "00000000-0000-4000-8000-000000000003",
		displayName: "Sam Lee",
		username: "sam",
		bio: null,
		avatarKey: null,
		nativeLanguage: "English",
		learningLanguage: "Español",
		timezone: null,
		createdAt: "2026-01-01T00:00:00.000Z",
		updatedAt: "2026-01-01T00:00:00.000Z",
	},
};

// The fake access token MSW hands out for a Persona, and the reverse lookup
// the default handlers use to answer as the right Persona.
export function tokenFor(persona: Persona) {
	return `test-token-${persona}`;
}

export function personaForRequest(request: Request): Persona | undefined {
	const token = request.headers.get("Authorization")?.replace(/^Bearer /, "");
	return (Object.keys(profiles) as Persona[]).find(
		(persona) => tokenFor(persona) === token,
	);
}
