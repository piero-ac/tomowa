/** URL paths, so links and routes agree. Add new screens here and in routes.tsx. */
export const paths = {
	signIn: "/sign-in",
	find: "/find",
	availability: "/availability",
	sessions: "/sessions",
	profile: "/profile",
	/** Route pattern of the Owner page; link to one with `ownerPath(id)`. */
	owner: "/owners/:ownerId",
} as const;

/** The Owner page of one Owner. */
export function ownerPath(ownerId: string) {
	return `/owners/${encodeURIComponent(ownerId)}`;
}
