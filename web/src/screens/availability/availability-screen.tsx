import { PlusIcon, TriangleAlertIcon } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { AvailabilityEditor } from "./availability-editor";
import { DeleteAvailabilityButton } from "./delete-availability-button";

type Availability = ApiSchemas["Availability"];
type Profile = ApiSchemas["Profile"];

/** The "New availability" tab's value. */
const newTab = "new";

/**
 * Availability: one tab per Availability plus "New availability" (the
 * first-time state). With a single Availability, or none, there are no tabs.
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
					<AvailabilityTabs
						availabilities={availabilities.data.items}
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

interface Tab {
	value: string;
	label: string;
	/** The editor's React key (see `published` below). */
	key: string;
	availability: Availability | null;
}

function AvailabilityTabs({
	availabilities,
	profile,
}: {
	availabilities: Availability[];
	profile: Profile;
}) {
	// Each "New availability" editor gets a fresh key. One that publishes keeps
	// its key (recorded here by the new ID) when it becomes that Availability's
	// tab, so it isn't remounted and still says "Availability published".
	const [newKey, setNewKey] = useState(0);
	const [published, setPublished] = useState<Record<string, string>>({});
	const [selected, setSelected] = useState<string>();

	const listedIds = new Set(availabilities.map((a) => a.availabilityId));
	const saved: Tab[] = [
		...availabilities.map((availability) => ({
			value: availability.availabilityId,
			label: languagePair(availability),
			key:
				published[availability.availabilityId] ?? availability.availabilityId,
			availability,
		})),
		// Published, but the list hasn't been refetched yet.
		...Object.entries(published)
			.filter(([id]) => !listedIds.has(id))
			.map(([id, key]) => ({
				value: id,
				label: "New availability",
				key,
				availability: null,
			})),
	];
	const draft: Tab = {
		value: newTab,
		label: "New availability",
		key: `new-${newKey}`,
		availability: null,
	};
	const tabs = [...saved, draft];
	const current =
		tabs.find((tab) => tab.value === selected) ?? saved[0] ?? draft;

	const panel = (tab: Tab, withNewButton = false) => (
		<>
			<AvailabilityEditor
				key={tab.key}
				availability={tab.availability}
				profile={profile}
				onPublished={(id) => {
					setPublished((keys) => ({ ...keys, [id]: tab.key }));
					setNewKey((key) => key + 1);
					setSelected(id);
				}}
			/>
			{(tab.value !== newTab || withNewButton) && (
				<div className="flex flex-wrap justify-end gap-2">
					{tab.value !== newTab && (
						<DeleteAvailabilityButton
							availabilityId={tab.value}
							label={
								tab.availability
									? languagePair(tab.availability)
									: "this availability"
							}
							onDeleted={() => {
								setPublished((keys) =>
									Object.fromEntries(
										Object.entries(keys).filter(([id]) => id !== tab.value),
									),
								);
								setSelected(undefined);
							}}
						/>
					)}
					{withNewButton && (
						<Button
							type="button"
							variant="outline"
							className="h-11"
							onClick={() => setSelected(newTab)}
						>
							<PlusIcon />
							New availability
						</Button>
					)}
				</div>
			)}
		</>
	);

	// No tabs for one Availability (or none), unless "New availability" is open.
	if (saved.length === 0) return panel(draft);
	if (saved.length === 1 && current.value !== newTab) {
		return panel(current, true);
	}

	return (
		<Tabs value={current.value} onValueChange={setSelected} className="gap-5">
			<TabsList
				aria-label="Your availabilities"
				className="h-11 w-full justify-start overflow-x-auto"
			>
				{tabs.map((tab) => (
					<TabsTrigger key={tab.key} value={tab.value}>
						{tab.label}
					</TabsTrigger>
				))}
			</TabsList>
			{/* Every editor stays mounted, hidden when inactive, so switching tabs
			    keeps unsaved edits. */}
			{tabs.map((tab) => (
				<TabsContent
					key={tab.key}
					value={tab.value}
					forceMount
					hidden={tab.value !== current.value}
					className="flex flex-col gap-3 data-[state=inactive]:hidden"
				>
					{panel(tab)}
				</TabsContent>
			))}
		</Tabs>
	);
}

function languagePair(availability: Availability) {
	return `${availability.targetLanguage} · help in ${availability.helpLanguage}`;
}
