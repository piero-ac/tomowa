import { CalendarXIcon } from "lucide-react";

import { useMyProfile } from "@/api/queries/me";
import {
	isActiveRequest,
	useMySessionRequests,
} from "@/api/queries/session-requests";
import { useOpenSessions } from "@/api/queries/sessions";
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
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import { OpenSessionCard, type OpenSessionAction } from "./open-session-card";

const cardGrid =
	"grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3";

/** Upcoming published Sessions anyone can ask to join, a page at a time. */
export function OpenSessionsTab() {
	const sessions = useOpenSessions();
	const { timeZone } = useViewerTimeZone();
	const profile = useMyProfile();
	const myRequests = useMySessionRequests();
	const requestedSessionIds = new Set(
		(myRequests.data ?? [])
			.filter(isActiveRequest)
			.map((request) => request.sessionId),
	);

	function actionFor(session: {
		sessionId: string;
		ownerId: string;
	}): OpenSessionAction {
		if (!profile.data || !myRequests.data) return "unknown";
		if (session.ownerId === profile.data.userId) return "own";
		if (requestedSessionIds.has(session.sessionId)) return "requested";
		return "request";
	}

	if (sessions.isPending) return <OpenSessionCardsLoading />;

	if (sessions.isError) {
		return (
			<Alert variant="destructive">
				<AlertTitle>Couldn't load open sessions</AlertTitle>
				<AlertDescription>{sessions.error.message}</AlertDescription>
			</Alert>
		);
	}

	const items = sessions.data.pages.flatMap((page) => page.items);

	if (items.length === 0) {
		return (
			<Empty className="border">
				<EmptyHeader>
					<EmptyMedia variant="icon">
						<CalendarXIcon />
					</EmptyMedia>
					<EmptyTitle>No open sessions right now</EmptyTitle>
					<EmptyDescription>
						Nobody has published a session yet. Check back later, or find a
						person in People and propose a time.
					</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			{myRequests.isError && (
				<Alert variant="destructive">
					<AlertTitle>Couldn't check your requests</AlertTitle>
					<AlertDescription>
						{myRequests.error.message} Requesting is unavailable until this
						loads.
					</AlertDescription>
				</Alert>
			)}
			<div className={cardGrid}>
				{items.map((session) => (
					<OpenSessionCard
						key={session.sessionId}
						session={session}
						timeZone={timeZone}
						action={actionFor(session)}
					/>
				))}
			</div>
			{sessions.hasNextPage && (
				<Button
					variant="outline"
					className="self-center"
					disabled={sessions.isFetchingNextPage}
					onClick={() => void sessions.fetchNextPage()}
				>
					{sessions.isFetchingNextPage ? "Loading…" : "Load more"}
				</Button>
			)}
		</div>
	);
}

function OpenSessionCardsLoading() {
	return (
		<div aria-label="Loading open sessions" className={cardGrid}>
			{[0, 1].map((index) => (
				<Skeleton key={index} className="h-56 rounded-xl" />
			))}
		</div>
	);
}
