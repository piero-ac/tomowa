import {
	CalendarIcon,
	MessageSquareIcon,
	SearchIcon,
	UserIcon,
	type LucideIcon,
} from "lucide-react";
import type { ComponentType } from "react";
import { NavLink } from "react-router";

import { useRequestsToReview } from "@/api/queries/session-requests";
import { Logo } from "@/components/logo";
import { Badge } from "@/components/ui/badge";

import { paths } from "./paths";

const items: {
	to: string;
	label: string;
	icon: LucideIcon;
	/** A count badge next to the label, rendered only when there's something to count. */
	CountBadge?: ComponentType;
}[] = [
	{ to: paths.find, label: "Find", icon: SearchIcon },
	{ to: paths.availability, label: "Availability", icon: CalendarIcon },
	{
		to: paths.sessions,
		label: "Sessions",
		icon: MessageSquareIcon,
		CountBadge: RequestsToReviewBadge,
	},
	{ to: paths.profile, label: "Profile", icon: UserIcon },
];

/**
 * Main navigation as in the design: a bottom bar on mobile, a side bar with
 * the brand from the `desktop` breakpoint. NavLink sets aria-current="page".
 */
export function MainNav() {
	return (
		<nav
			aria-label="Main"
			className="sticky bottom-0 flex gap-0.5 border-t bg-background px-2 py-1.5 desktop:static desktop:order-first desktop:w-[236px] desktop:flex-none desktop:flex-col desktop:gap-1 desktop:border-t-0 desktop:border-r desktop:px-3 desktop:py-5"
		>
			<Logo className="hidden px-3 pt-1 pb-5 text-xl desktop:flex" />
			{items.map(({ to, label, icon: Icon, CountBadge }) => (
				<NavLink
					key={to}
					to={to}
					className="group relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-xs font-medium text-muted-foreground hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none aria-[current=page]:bg-accent aria-[current=page]:text-foreground desktop:min-h-11 desktop:flex-none desktop:flex-row desktop:justify-start desktop:gap-3 desktop:px-3 desktop:text-sm"
				>
					<Icon
						aria-hidden="true"
						className="size-5 group-aria-[current=page]:text-primary"
					/>
					<span>{label}</span>
					{CountBadge && <CountBadge />}
				</NavLink>
			))}
		</nav>
	);
}

/** How many Session Requests await the viewer's decision. */
function RequestsToReviewBadge() {
	const { data } = useRequestsToReview();
	if (!data || data.total === 0) return null;

	return (
		<Badge className="absolute top-1 right-[calc(50%-1.75rem)] h-5 min-w-5 px-1.5 tabular-nums desktop:static desktop:ml-auto">
			<span aria-hidden="true">{data.total}</span>
			{/* The link reads "Sessions, 2 to review". */}
			<span className="sr-only">{`, ${data.total} to review`}</span>
		</Badge>
	);
}
