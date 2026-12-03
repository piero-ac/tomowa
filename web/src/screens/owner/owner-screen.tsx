import { ChevronLeftIcon, UserXIcon } from "lucide-react";
import { Link, useParams } from "react-router";

import { ApiError, type ApiSchemas } from "@/api/client";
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
import { nameOf } from "@/lib/people";

import { OwnerProfileCard } from "./owner-profile-card";
import { ProposeTimeCard } from "./propose-time-card";

type Availability = ApiSchemas["Availability"];
type PublicProfile = ApiSchemas["PublicProfile"];

/**
 * The Owner page: who the Owner is, their Availability (an Owner has at most
 * one, ADR-0008), and proposing a time at one of its Openings.
 */
export function OwnerScreen() {
	const { ownerId = "" } = useParams();
	const owner = useOwnerAvailabilities(ownerId);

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
			{owner.isPending ? (
				<OwnerPageLoading />
			) : owner.isError ? (
				<OwnerNotLoaded error={owner.error} />
			) : (
				<OwnerAvailabilityView
					owner={owner.data.owner}
					availability={owner.data.availabilities[0]}
				/>
			)}
		</>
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
