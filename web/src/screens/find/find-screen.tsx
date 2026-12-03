import type { ReactNode } from "react";
import { Link } from "react-router";

import { useMyProfile } from "@/api/queries/me";
import { paths } from "@/app/paths";
import { ScreenHeader } from "@/components/layout/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { OpenSessionsTab } from "./open-sessions-tab";
import { PeopleTab, type LanguageMatch } from "./people-tab";

export function FindScreen() {
	const profile = useMyProfile();
	const { learningLanguage, nativeLanguage } = profile.data ?? {};
	const match: LanguageMatch | null =
		learningLanguage && nativeLanguage
			? { learningLanguage, nativeLanguage }
			: null;

	// Find's tabs, in order.
	const tabs: { value: string; label: string; content: ReactNode }[] = [
		{ value: "people", label: "People", content: <PeopleTab match={match} /> },
		{ value: "sessions", label: "Open sessions", content: <OpenSessionsTab /> },
	];

	return (
		<>
			<ScreenHeader
				title="Find a practice partner"
				description="One-to-one speaking practice, at times that work for both of you."
			/>
			{profile.isPending ? (
				<Skeleton className="h-24 rounded-xl" />
			) : (
				<>
					{match && <YourLanguageMatch match={match} />}
					<Tabs defaultValue={tabs[0]!.value} className="gap-5">
						<TabsList aria-label="Browse" className="h-11 w-full">
							{tabs.map((tab) => (
								<TabsTrigger key={tab.value} value={tab.value}>
									{tab.label}
								</TabsTrigger>
							))}
						</TabsList>
						{tabs.map((tab) => (
							<TabsContent key={tab.value} value={tab.value}>
								{tab.content}
							</TabsContent>
						))}
					</Tabs>
				</>
			)}
		</>
	);
}

/** What Find matches on, with a way to change it. */
function YourLanguageMatch({ match }: { match: LanguageMatch }) {
	return (
		<Card aria-label="Your language match" className="py-4" role="region">
			<CardContent className="flex flex-col gap-3 px-4">
				<p className="text-sm">
					Showing people who speak <strong>{match.learningLanguage}</strong> and
					are learning <strong>{match.nativeLanguage}</strong>.
				</p>
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap gap-2">
						<Badge variant="secondary">
							You speak · {match.nativeLanguage}
						</Badge>
						<Badge>You're learning · {match.learningLanguage}</Badge>
					</div>
					<Button asChild variant="outline">
						<Link to={paths.profile}>Edit languages</Link>
					</Button>
				</div>
			</CardContent>
		</Card>
	);
}
