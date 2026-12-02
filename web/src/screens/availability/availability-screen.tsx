import { TriangleAlertIcon } from "lucide-react";

import { useMyAvailabilities } from "@/api/queries/availabilities";
import { useMyProfile } from "@/api/queries/me";
import { ScreenHeader } from "@/components/layout/screen-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

import { AvailabilityEditor } from "./availability-editor";

/**
 * Availability: edits the Owner's first Availability, or shows the first-time
 * state when they have none.
 */
export function AvailabilityScreen() {
	const profile = useMyProfile();
	const availabilities = useMyAvailabilities();
	const error = profile.error ?? availabilities.error;

	return (
		<>
			<ScreenHeader
				title="Your availability"
				description="People can propose a session at any open time inside these weekly hours. Time you've already committed is hidden automatically."
			/>
			{error ? (
				<Alert variant="destructive">
					<TriangleAlertIcon />
					<AlertTitle>Couldn't load your availability</AlertTitle>
					<AlertDescription>{error.message}</AlertDescription>
				</Alert>
			) : profile.data && availabilities.data ? (
				<AvailabilityEditor
					availability={availabilities.data.items[0] ?? null}
					profile={profile.data}
				/>
			) : (
				<div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3">
					<Skeleton className="h-96" />
					<Skeleton className="h-96" />
				</div>
			)}
		</>
	);
}
