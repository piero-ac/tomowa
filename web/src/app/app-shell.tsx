import { Outlet } from "react-router";

import { useMyProfile } from "@/api/queries/me";
import { useAuth } from "@/auth/auth-provider";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

import { MainNav } from "./main-nav";
import { TimeZoneBadge } from "./time-zone-badge";

/**
 * The signed-in layout from the design: bottom nav on mobile, side nav from
 * the `desktop` breakpoint (840px), and a top bar above each screen.
 */
export function AppShell() {
	return (
		<div className="flex min-h-svh flex-col desktop:flex-row">
			<main className="mx-auto flex w-full max-w-[1040px] min-w-0 flex-1 flex-col gap-5 px-4 pt-4 pb-7 desktop:px-10 desktop:pt-8 desktop:pb-10">
				<header className="flex items-center justify-between gap-3">
					<Logo className="desktop:hidden" />
					<TimeZoneBadge />
					<AccountMenu />
				</header>
				<Outlet />
			</main>
			<MainNav />
		</div>
	);
}

function AccountMenu() {
	const { session, signOut } = useAuth();
	const profile = useMyProfile();

	const name = profile.data?.displayName ?? session?.role;

	return (
		<div className="ml-auto flex items-center gap-2 text-sm">
			{name && (
				<span className="text-muted-foreground">
					Signed in as <span className="text-foreground">{name}</span>
				</span>
			)}
			<Button variant="outline" size="sm" onClick={signOut}>
				Sign out
			</Button>
		</div>
	);
}
