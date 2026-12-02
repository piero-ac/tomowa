import { ChevronLeftIcon, UserXIcon } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";

import { ApiError, type ApiSchemas } from "@/api/client";
import { useMyProfile } from "@/api/queries/me";
import { useOwnerAvailabilities } from "@/api/queries/owners";
import { paths } from "@/app/paths";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { nameOf } from "@/lib/people";

import { OwnerProfileCard } from "./owner-profile-card";
import { ProposeTimeCard } from "./propose-time-card";

type Availability = ApiSchemas["Availability"];
type PublicProfile = ApiSchemas["PublicProfile"];

/**
 * The Owner page: who the Owner is, their Availabilities (as tabs when there
 * is more than one, matching ones first), and proposing a time at one of the
 * selected Availability's Openings.
 */
export function OwnerScreen() {
	const { ownerId = "" } = useParams();
	const owner = useOwnerAvailabilities(ownerId);
	const viewer = useMyProfile();

	return (
		<>
			<div>
				<Button asChild variant="ghost" className="pl-2">
					<Link to={paths.find}>
						<ChevronLeftIcon aria-hidden="true" />
						Back to results
					</Link>
				</Button>
			</div>
			{owner.isPending || viewer.isPending ? (
				<OwnerPageLoading />
			) : owner.isError ? (
				<OwnerNotLoaded error={owner.error} />
			) : (
				<OwnerAvailabilities
					owner={owner.data.owner}
					availabilities={matchingFirst(owner.data.availabilities, viewer.data)}
				/>
			)}
		</>
	);
}

/**
 * The Availabilities that practise the viewer's Learning Language with help
 * in their Native Language first (like Find), each group in the API's order.
 */
function matchingFirst(
	availabilities: Availability[],
	viewer?: ApiSchemas["Profile"],
) {
	const same = (a: string | null | undefined, b: string) =>
		a?.toLowerCase() === b.toLowerCase();
	const matches = (availability: Availability) =>
		same(viewer?.learningLanguage, availability.targetLanguage) &&
		same(viewer?.nativeLanguage, availability.helpLanguage);

	return [
		...availabilities.filter(matches),
		...availabilities.filter((availability) => !matches(availability)),
	];
}

function languagePair(availability: Availability) {
	return `${availability.targetLanguage} · help in ${availability.helpLanguage}`;
}

function OwnerAvailabilities({
	owner,
	availabilities,
}: {
	owner: PublicProfile;
	availabilities: Availability[];
}) {
	const [selectedId, setSelectedId] = useState(
		availabilities[0]?.availabilityId,
	);

	if (availabilities.length <= 1) {
		return (
			<OwnerAvailabilityView owner={owner} availability={availabilities[0]} />
		);
	}

	return (
		<Tabs value={selectedId} onValueChange={setSelectedId} className="gap-4">
			<TabsList className="h-11 w-full justify-start overflow-x-auto desktop:w-fit">
				{availabilities.map((availability) => (
					<TabsTrigger
						key={availability.availabilityId}
						value={availability.availabilityId}
					>
						{languagePair(availability)}
					</TabsTrigger>
				))}
			</TabsList>
			{availabilities.map((availability) => (
				<TabsContent
					key={availability.availabilityId}
					value={availability.availabilityId}
				>
					<OwnerAvailabilityView owner={owner} availability={availability} />
				</TabsContent>
			))}
		</Tabs>
	);
}

function OwnerAvailabilityView({
	owner,
	availability,
}: {
	owner: PublicProfile;
	availability?: Availability;
}) {
	return (
		<div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3">
			<OwnerProfileCard owner={owner} availability={availability} />
			{availability ? (
				<ProposeTimeCard owner={owner} availability={availability} />
			) : (
				<Empty className="border bg-card">
					<EmptyHeader>
						<EmptyTitle>No availability right now</EmptyTitle>
						<EmptyDescription>
							{nameOf(owner)} isn't offering any weekly hours at the moment.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			)}
		</div>
	);
}

function OwnerNotLoaded({ error }: { error: Error }) {
	if (error instanceof ApiError && error.status === 404) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<UserXIcon />
					</EmptyMedia>
					<EmptyTitle>This person isn't on Tomowa</EmptyTitle>
					<EmptyDescription>
						They may have left. Go back to your results to find someone else.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<Alert variant="destructive">
			<AlertTitle>Couldn't load this person</AlertTitle>
			<AlertDescription>{error.message}</AlertDescription>
		</Alert>
	);
}

function OwnerPageLoading() {
	return (
		<div
			aria-label="Loading"
			className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3"
		>
			<Skeleton className="h-72 rounded-xl" />
			<Skeleton className="h-96 rounded-xl" />
		</div>
	);
}
