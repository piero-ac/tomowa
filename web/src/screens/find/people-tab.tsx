import { SearchIcon, UsersIcon } from "lucide-react";
import { Link } from "react-router";

import { useMatchingOwners } from "@/api/queries/owners";
import { paths } from "@/app/paths";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";

import { OwnerCard } from "./owner-card";

/** The viewer's two languages; Find matches Availabilities against them. */
export interface LanguageMatch {
	learningLanguage: string;
	nativeLanguage: string;
}

/**
 * Owners whose Availabilities practise the viewer's Learning Language with
 * help in their Native Language, a page at a time.
 */
export function PeopleTab({ match }: { match: LanguageMatch | null }) {
	if (!match) return <SetYourLanguages />;
	return <MatchingOwners match={match} />;
}

function MatchingOwners({ match }: { match: LanguageMatch }) {
	const owners = useMatchingOwners({
		targetLanguage: match.learningLanguage,
		helpLanguage: match.nativeLanguage,
	});

	if (owners.isPending) return <OwnerCardsLoading />;

	if (owners.isError) {
		return (
			<Alert variant="destructive">
				<AlertTitle>Couldn't load people</AlertTitle>
				<AlertDescription>{owners.error.message}</AlertDescription>
			</Alert>
		);
	}

	const items = owners.data.pages.flatMap((page) => page.items);

	if (items.length === 0) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<SearchIcon />
					</EmptyMedia>
					<EmptyTitle>No one matches your languages yet</EmptyTitle>
					<EmptyDescription>
						Nobody offers {match.learningLanguage} with help in{" "}
						{match.nativeLanguage} right now. Try changing your languages, or
						check back later.
					</EmptyDescription>
				</EmptyHeader>
				<EmptyContent>
					<Button asChild variant="outline">
						<Link to={paths.profile}>Change your languages</Link>
					</Button>
				</EmptyContent>
			</Empty>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3">
				{items.map((owner) => (
					<OwnerCard key={owner.owner.userId} owner={owner} />
				))}
			</div>
			{owners.hasNextPage && (
				<Button
					variant="outline"
					className="self-center"
					disabled={owners.isFetchingNextPage}
					onClick={() => void owners.fetchNextPage()}
				>
					{owners.isFetchingNextPage ? "Loading…" : "Load more"}
				</Button>
			)}
		</div>
	);
}

function SetYourLanguages() {
	return (
		<Empty className="border">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<UsersIcon />
				</EmptyMedia>
				<EmptyTitle>Set your languages</EmptyTitle>
				<EmptyDescription>
					Add your Native Language and Learning Language to your profile, so we
					can find people to practise with.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button asChild>
					<Link to={paths.profile}>Set your languages</Link>
				</Button>
			</EmptyContent>
		</Empty>
	);
}

function OwnerCardsLoading() {
	return (
		<div
			aria-label="Loading people"
			className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] gap-3"
		>
			{[0, 1].map((index) => (
				<Skeleton key={index} className="h-64 rounded-xl" />
			))}
		</div>
	);
}
