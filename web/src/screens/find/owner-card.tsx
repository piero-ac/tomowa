import { CalendarDaysIcon } from "lucide-react";
import { Link } from "react-router";

import type { ApiSchemas } from "@/api/client";
import { ownerPath } from "@/app/paths";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { formatWeekdays, initialsOf } from "@/lib/people";
import { placeOf, utcOffsetOf } from "@/lib/time-zone";

/** One Owner in Find: who they are, what they offer, and when. */
export function OwnerCard({
	owner: { owner, availabilities },
}: {
	owner: ApiSchemas["Owner"];
}) {
	const name = owner.displayName ?? owner.username ?? "Tomowa member";
	const weekdays = formatWeekdays(
		availabilities.flatMap((availability) => availability.weekdays),
	);

	return (
		<Card role="article" aria-label={name} className="gap-4 py-4">
			<CardHeader className="flex flex-row items-center gap-3 px-4">
				<Avatar className="size-12">
					<AvatarFallback className="text-base">
						{initialsOf(name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<CardTitle>
						<h3>{name}</h3>
					</CardTitle>
					{owner.timezone && (
						<CardDescription>
							{placeOf(owner.timezone)} · {utcOffsetOf(owner.timezone)}
						</CardDescription>
					)}
				</div>
			</CardHeader>
			<CardContent className="flex flex-col gap-3 px-4">
				{owner.bio && <p className="text-sm">{owner.bio}</p>}
				<div className="flex flex-wrap gap-2">
					{owner.nativeLanguage && (
						<Badge variant="secondary">Speaks · {owner.nativeLanguage}</Badge>
					)}
					{owner.learningLanguage && (
						<Badge>Learning · {owner.learningLanguage}</Badge>
					)}
				</div>
				<div
					className="flex flex-wrap gap-2"
					aria-label="Matching availabilities"
				>
					{availabilities.map((availability) => (
						<Badge key={availability.availabilityId} variant="outline">
							{availability.targetLanguage} · help in{" "}
							{availability.helpLanguage}
						</Badge>
					))}
				</div>
				{weekdays && (
					<p className="flex items-center gap-1.5 text-sm text-muted-foreground">
						<CalendarDaysIcon aria-hidden="true" className="size-4" />
						<span className="sr-only">Available on </span>
						<span className="font-medium text-foreground">{weekdays}</span>
					</p>
				)}
			</CardContent>
			<CardFooter className="px-4">
				<Button asChild size="lg" className="flex-1">
					<Link to={ownerPath(owner.userId)}>Show availability</Link>
				</Button>
			</CardFooter>
		</Card>
	);
}
