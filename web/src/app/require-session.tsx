import { Navigate, Outlet, useLocation } from "react-router";

import { useAuth } from "@/auth/auth-provider";

import { paths } from "./paths";

/** Renders its child routes only when signed in; otherwise the Persona picker. */
export function RequireSession() {
	const { session } = useAuth();
	const location = useLocation();

	if (!session) {
		return (
			<Navigate
				to={paths.signIn}
				replace
				state={{ from: location.pathname + location.search }}
			/>
		);
	}

	return <Outlet />;
}
