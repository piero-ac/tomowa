import type { ApiSchemas } from "@/api/client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatWeekdays, initialsOf, nameOf } from "@/lib/people";
import { timeZoneLabel } from "@/time-zone/time-zone";
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import { timeDifferenceLabel } from "./opening-days";

/** "needs 24 hours' notice", "needs 1 hour's notice" or "no minimum notice". */
function noticeLabel(hours: number) {
	if (hours === 0) return "no minimum notice";
	return hours === 1 ? "needs 1 hour's notice" : `needs ${hours} hours' notice`;
}

/** Who the Owner is, and what the selected Availability offers. */
export function OwnerProfileCard({
	owner,
	availability,
}: {
	owner: ApiSchemas["PublicProfile"];
	availability?: ApiSchemas["Availability"];
}) {
	const { timeZone } = useViewerTimeZone();
	const name = nameOf(owner);
	const weekdays = availability
		? formatWeekdays(
				availability.windows.map((window) => window.weekday),
				", ",
			)
		: "";

	return (
		<Card aria-label={name} role="region" className="gap-4 py-4">
			<CardHeader className="flex flex-row items-center gap-3.5 px-4">
				<Avatar className="size-16">
					<AvatarFallback className="text-xl">
						{initialsOf(name)}
					</AvatarFallback>
				</Avatar>
				<div className="min-w-0 flex-1">
					<h1 className="text-[22px] leading-tight font-semibold tracking-tight">
						{name}
					</h1>
					{owner.timezone && (
						<CardDescription>
							{timeZoneLabel(owner.timezone)} ·{" "}
							{timeDifferenceLabel(owner.timezone, timeZone)}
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
				{availability && (
					<>
						<Separator />
						<div className="flex flex-col gap-1.5">
							<p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
								Weekly availability
							</p>
							<p className="text-sm">
								Practise <strong>{availability.targetLanguage}</strong>, with
								help in <strong>{availability.helpLanguage}</strong>
							</p>
							<p className="text-sm text-muted-foreground">
								{[weekdays, noticeLabel(availability.minimumNoticeHours)]
									.filter(Boolean)
									.join(" · ")}
							</p>
							{availability.description && (
								<p className="text-sm text-muted-foreground">
									{availability.description}
								</p>
							)}
						</div>
					</>
				)}
			</CardContent>
		</Card>
	);
}
