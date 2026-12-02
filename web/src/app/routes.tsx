import { Navigate, type createBrowserRouter } from "react-router";

import { AvailabilityScreen } from "@/screens/availability/availability-screen";
import { FindScreen } from "@/screens/find/find-screen";
import { OwnerScreen } from "@/screens/owner/owner-screen";
import { ProfileScreen } from "@/screens/profile/profile-screen";
import { SessionsScreen } from "@/screens/sessions/sessions-screen";
import { SignInScreen } from "@/screens/sign-in/sign-in-screen";

import { AppShell } from "./app-shell";
import { paths } from "./paths";
import { RequireSession } from "./require-session";

type RouteObject = Parameters<typeof createBrowserRouter>[0][number];

/**
 * Every route in the app. Screens that need a signed-in Persona go under
 * RequireSession, which redirects to the Persona picker otherwise; screens
 * with the nav go under AppShell.
 */
export const routes: RouteObject[] = [
	{ path: paths.signIn, element: <SignInScreen /> },
	{
		element: <RequireSession />,
		children: [
			{
				element: <AppShell />,
				children: [
					{ index: true, element: <Navigate to={paths.find} replace /> },
					{ path: paths.find, element: <FindScreen /> },
					{ path: paths.owner, element: <OwnerScreen /> },
					{ path: paths.availability, element: <AvailabilityScreen /> },
					{ path: paths.sessions, element: <SessionsScreen /> },
					{ path: paths.profile, element: <ProfileScreen /> },
				],
			},
		],
	},
	{ path: "*", element: <Navigate to={paths.find} replace /> },
];
