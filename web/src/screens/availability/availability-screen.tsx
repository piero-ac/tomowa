import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";

import type { ApiSchemas } from "@/api/client";
import { useMyAvailabilities } from "@/api/queries/availabilities";
import { useMyProfile } from "@/api/queries/me";
import { paths } from "@/app/paths";
import { ScreenHeader } from "@/components/layout/screen-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

import { AvailabilityEditor } from "./availability-editor";
import { DeleteAvailabilityButton } from "./delete-availability-button";

type Availability = ApiSchemas["Availability"];
type Profile = ApiSchemas["Profile"];

/**
 * Availability: the Owner's one Availability in an editor with "Delete
 * availability", or the first-time state when they have none (ADR-0008).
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
				<>
					{!profile.data.timezone && (
						<Alert variant="warning">
							<TriangleAlertIcon />
							<AlertTitle>Add your time zone first</AlertTitle>
							<AlertDescription>
								Weekly hours are written in your own time zone, so we need it
								before you can publish availability.
								<Button asChild variant="outline" className="mt-2.5">
									<Link to={paths.profile}>Go to profile</Link>
								</Button>
							</AlertDescription>
						</Alert>
					)}
					<OwnAvailability
						availability={availabilities.data[0] ?? null}
						profile={profile.data}
					/>
				</>
			) : (
				<div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3">
					<Skeleton className="h-96" />
					<Skeleton className="h-96" />
				</div>
			)}
		</>
	);
}

function OwnAvailability({
	availability,
	profile,
}: {
	availability: Availability | null;
	profile: Profile;
}) {
	// An editor keeps its own draft, so it is keyed by what it edits. The
	// first-time editor keeps its key once it publishes, so it isn't remounted
	// when the refetched list has the new Availability and still says
	// "Availability published". Deleting starts a fresh first-time editor.
	const [draftKey, setDraftKey] = useState(0);
	const [publishedId, setPublishedId] = useState<string>();
	const availabilityId = availability?.availabilityId ?? publishedId;
	const editorKey =
		availability && availability.availabilityId !== publishedId
			? availability.availabilityId
			: `draft-${draftKey}`;

	return (
		<>
			<AvailabilityEditor
				key={editorKey}
				availability={availability}
				profile={profile}
				onPublished={setPublishedId}
			/>
			{availabilityId && (
				<div className="flex flex-wrap justify-end gap-2">
					<DeleteAvailabilityButton
						availabilityId={availabilityId}
						label={
							availability ? languagePair(availability) : "this availability"
						}
						onDeleted={() => {
							setPublishedId(undefined);
							setDraftKey((key) => key + 1);
						}}
					/>
				</div>
			)}
		</>
	);
}

function languagePair(availability: Availability) {
	return `${availability.targetLanguage} · help in ${availability.helpLanguage}`;
}
