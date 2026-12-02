import { CalendarDaysIcon, CheckIcon, ClockIcon } from "lucide-react";

import type { ApiSchemas } from "@/api/client";
import { useRequestSession } from "@/api/queries/sessions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { initialsOf } from "@/lib/people";
import { formatDate, formatTime } from "@/time-zone/time-zone";

/**
 * What the viewer can do with a Session: request it, nothing (they own it or
 * already have an Active Session Request for it), or wait while that's known.
 */
export type OpenSessionAction = "request" | "requested" | "own" | "unknown";

/**
 * One published open Session in Find: what, when, and who hosts it, with
 * "Request this session".
 */
export function OpenSessionCard({
	session,
	timeZone,
	action,
}: {
	session: ApiSchemas["SessionWithOwner"];
	/** The viewer's time zone; the start is shown in it. */
	timeZone: string;
	action: OpenSessionAction;
}) {
	const ownerName =
		session.owner.displayName ?? session.owner.username ?? "Tomowa member";
	const request = useRequestSession();
	const requested = action === "requested" || request.isSuccess;

	return (
		<Card role="article" aria-label={session.title} className="gap-4 py-4">
			<CardHeader className="px-4">
				<CardTitle>
					<h3>{session.title}</h3>
				</CardTitle>
				{session.description && (
					<CardDescription>{session.description}</CardDescription>
				)}
			</CardHeader>
			<CardContent className="flex flex-col gap-3 px-4">
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
					<span className="flex items-center gap-1.5">
						<CalendarDaysIcon
							aria-hidden="true"
							className="size-4 text-muted-foreground"
						/>
						<span className="font-medium">
							{formatDate(session.startsAt, timeZone)} ·{" "}
							{formatTime(session.startsAt, timeZone)}
						</span>
					</span>
					<span className="flex items-center gap-1.5">
						<ClockIcon
							aria-hidden="true"
							className="size-4 text-muted-foreground"
						/>
						<span>{session.durationMinutes} min</span>
					</span>
				</div>
				<div className="flex flex-wrap gap-2">
					<Badge variant="outline">
						{session.targetLanguage} · help in {session.helpLanguage}
					</Badge>
				</div>
				<div className="flex items-center gap-2 text-sm">
					<Avatar className="size-7">
						<AvatarFallback className="text-xs">
							{initialsOf(ownerName)}
						</AvatarFallback>
					</Avatar>
					<span className="text-muted-foreground">
						<span className="sr-only">Hosted by </span>
						<span className="font-medium text-foreground">{ownerName}</span>
					</span>
				</div>
			</CardContent>
			<CardFooter className="flex flex-col items-stretch gap-3 px-4">
				{request.isError && (
					<Alert variant="destructive">
						<AlertTitle>Couldn't request this session</AlertTitle>
						<AlertDescription>{request.error.message}</AlertDescription>
					</Alert>
				)}
				{action === "own" ? (
					<p className="text-center text-sm text-muted-foreground">
						This is your session.
					</p>
				) : requested ? (
					<p
						role="status"
						className="flex items-center justify-center gap-1.5 text-sm font-medium"
					>
						<CheckIcon aria-hidden="true" className="size-4 text-primary" />
						Request sent
					</p>
				) : (
					<Button
						size="lg"
						disabled={action === "unknown" || request.isPending}
						onClick={() => request.mutate(session.sessionId)}
					>
						{request.isPending ? "Sending…" : "Request this session"}
					</Button>
				)}
			</CardFooter>
		</Card>
	);
}
