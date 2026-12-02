import { GlobeIcon } from "lucide-react";
import { Link } from "react-router";

import { Badge } from "@/components/ui/badge";
import { timeZoneLabel } from "@/time-zone/time-zone";
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import { paths } from "./paths";

/**
 * The header badge: the time zone every time on screen is shown in. Without
 * a Profile time zone that's the browser's, with a nudge to set one.
 */
export function TimeZoneBadge() {
	const { timeZone, fromProfile, isLoading } = useViewerTimeZone();
	if (isLoading) return null;

	return (
		<div className="flex items-center gap-2 text-sm">
			<Badge
				variant="outline"
				className="h-7 px-2.5 text-sm"
				title="Times are shown in this time zone"
			>
				<GlobeIcon aria-hidden="true" />
				{timeZoneLabel(timeZone)}
			</Badge>
			{!fromProfile && (
				<Link
					to={paths.profile}
					className="font-medium text-primary underline-offset-4 hover:underline"
				>
					Set your time zone
				</Link>
			)}
		</div>
	);
}
