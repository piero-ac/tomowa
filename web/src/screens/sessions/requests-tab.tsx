import { CheckIcon, ClockIcon, InboxIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";

import type { ApiSchemas } from "@/api/client";
import { useAvailabilities } from "@/api/queries/availabilities";
import {
	requestDurationMinutes,
	requestStartsAt,
	useCancelRequest,
	useDecideRequest,
	useMyPendingRequests,
	useRequestsToReview,
	type Decision,
} from "@/api/queries/session-requests";
import { paths } from "@/app/paths";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { initialsOf } from "@/lib/people";
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import { formatLanguages, formatTimeRange, profileName } from "./format";

type RequestToReview = ApiSchemas["RequestToReview"];
type UserSessionRequest = ApiSchemas["UserSessionRequest"];

/** Sessions → Requests: "To review" and "Sent by you". */
export function RequestsTab() {
	const toReview = useRequestsToReview();
	const sent = useMyPendingRequests();

	if (toReview.isPending || sent.isPending) {
		return <RequestsSkeleton />;
	}

	if (toReview.isError || sent.isError) {
		return (
			<Alert variant="destructive">
				<AlertTitle>Couldn't load your requests</AlertTitle>
				<AlertDescription>
					{(toReview.error ?? sent.error)?.message}
				</AlertDescription>
			</Alert>
		);
	}

	if (toReview.data.items.length === 0 && sent.data.length === 0) {
		return <NoRequests />;
	}

	return (
		<div className="flex flex-col gap-5">
			<ToReview items={toReview.data.items} />
			<Separator />
			<SentByYou items={sent.data} />
		</div>
	);
}

function ToReview({ items }: { items: RequestToReview[] }) {
	const { timeZone } = useViewerTimeZone();
	const decide = useDecideRequest();
	const [approving, setApproving] = useState<RequestToReview | null>(null);
	const [failure, setFailure] = useState<{
		decision: Decision;
		message: string;
	} | null>(null);

	function run(request: RequestToReview, decision: Decision) {
		setFailure(null);
		decide.mutate(
			{ request, decision },
			{
				onError: (error) => setFailure({ decision, message: error.message }),
			},
		);
	}

	return (
		<>
			<RequestSection
				title="To review"
				count={items.length}
				empty="Nothing to review. New requests for your Sessions and Availability show up here."
				alert={
					failure && (
						<Alert variant="destructive">
							<AlertTitle>Couldn't {failure.decision} the request</AlertTitle>
							<AlertDescription>{failure.message}</AlertDescription>
						</Alert>
					)
				}
			>
				{items.map((request) => {
					const name = profileName(request.requester);
					const busy =
						decide.isPending &&
						decide.variables?.request.requestId === request.requestId;
					return (
						<li key={request.requestId}>
							<RequestCard
								name={name}
								description={
									request.kind === "proposal"
										? "proposed a time"
										: `asked to join ${request.sessionTitle ?? "your Session"}`
								}
								when={formatTimeRange(
									request.startsAt,
									request.durationMinutes,
									timeZone,
								)}
								languages={formatLanguages(
									request.targetLanguage,
									request.helpLanguage,
								)}
								durationMinutes={request.durationMinutes}
								note={request.message}
							>
								<Button
									disabled={busy}
									onClick={() => setApproving(request)}
									aria-label={`Approve ${name}'s request`}
								>
									<CheckIcon aria-hidden="true" />
									Approve
								</Button>
								<Button
									variant="outline"
									disabled={busy}
									onClick={() => run(request, "decline")}
									aria-label={`Decline ${name}'s request`}
								>
									Decline
								</Button>
							</RequestCard>
						</li>
					);
				})}
			</RequestSection>
			<AlertDialog
				open={approving !== null}
				onOpenChange={(open) => !open && setApproving(null)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Approve{" "}
							{approving ? `${profileName(approving.requester)}'s` : "this"}{" "}
							request?
						</AlertDialogTitle>
						<AlertDialogDescription>
							It becomes a Booking. Every other pending request on this Session,
							and every proposal that overlaps it, will be Declined.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep reviewing</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => approving && run(approving, "approve")}
						>
							Approve
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);
}

function SentByYou({ items }: { items: UserSessionRequest[] }) {
	const { timeZone } = useViewerTimeZone();
	const cancel = useCancelRequest();
	const [failure, setFailure] = useState<string | null>(null);
	const availabilities = useAvailabilities(
		items.flatMap((item) =>
			item.session === null && item.availabilityId ? [item.availabilityId] : [],
		),
	);

	return (
		<RequestSection
			title="Sent by you"
			count={items.length}
			empty="You have no pending requests. Find a practice partner to send one."
			alert={
				failure && (
					<Alert variant="destructive">
						<AlertTitle>Couldn't cancel the request</AlertTitle>
						<AlertDescription>{failure}</AlertDescription>
					</Alert>
				)
			}
		>
			{items.map((request) => {
				const availability = request.availabilityId
					? availabilities.get(request.availabilityId)
					: undefined;
				const owner = request.session?.owner ?? availability?.owner;
				const name = owner ? profileName(owner) : "Owner";
				const targetLanguage =
					request.session?.targetLanguage ?? availability?.targetLanguage;
				const helpLanguage =
					request.session?.helpLanguage ?? availability?.helpLanguage;
				const durationMinutes = requestDurationMinutes(request);
				const busy =
					cancel.isPending && cancel.variables?.requestId === request.requestId;
				return (
					<li key={request.requestId}>
						<RequestCard
							name={name}
							description={
								request.session
									? `you asked to join ${request.session.title}`
									: "you proposed a time"
							}
							when={formatTimeRange(
								requestStartsAt(request),
								durationMinutes,
								timeZone,
							)}
							languages={
								targetLanguage && helpLanguage
									? formatLanguages(targetLanguage, helpLanguage)
									: undefined
							}
							durationMinutes={durationMinutes}
							note={request.message}
						>
							<Button
								variant="outline"
								disabled={busy}
								onClick={() => {
									setFailure(null);
									cancel.mutate(request, {
										onError: (error) => setFailure(error.message),
									});
								}}
							>
								Cancel Request
							</Button>
						</RequestCard>
					</li>
				);
			})}
		</RequestSection>
	);
}

function RequestSection({
	title,
	count,
	empty,
	alert,
	children,
}: {
	title: string;
	count: number;
	empty: string;
	alert?: ReactNode;
	/** One `<li>` per request. */
	children: ReactNode;
}) {
	const headingId = useId();

	return (
		<section className="flex flex-col gap-3">
			<h2 id={headingId} className="text-lg font-semibold">
				{title}
			</h2>
			{alert}
			{count > 0 ? (
				<ul
					aria-labelledby={headingId}
					className="grid gap-3 desktop:grid-cols-2"
				>
					{children}
				</ul>
			) : (
				<p className="text-sm text-muted-foreground">{empty}</p>
			)}
		</section>
	);
}

function RequestCard({
	name,
	description,
	when,
	languages,
	durationMinutes,
	note,
	children,
}: {
	name: string;
	description: string;
	when: string;
	languages?: string;
	durationMinutes: number;
	note: string | null;
	children: ReactNode;
}) {
	return (
		<Card className="h-full">
			<CardHeader className="flex items-center gap-3">
				<Avatar>
					<AvatarFallback>{initialsOf(name)}</AvatarFallback>
				</Avatar>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<CardTitle>{name}</CardTitle>
					<CardDescription>{description}</CardDescription>
				</div>
				<Badge variant="secondary">Pending</Badge>
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				<p className="flex items-center gap-2 text-sm">
					<ClockIcon
						aria-hidden="true"
						className="size-4 text-muted-foreground"
					/>
					<span>{when}</span>
				</p>
				<div className="flex flex-wrap gap-2">
					{languages && <Badge variant="secondary">{languages}</Badge>}
					<Badge variant="outline">{durationMinutes} min</Badge>
				</div>
				{note && <p className="text-sm text-muted-foreground">{note}</p>}
			</CardContent>
			<CardFooter className="flex gap-2">{children}</CardFooter>
		</Card>
	);
}

function NoRequests() {
	return (
		<Empty className="border">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<InboxIcon aria-hidden="true" />
				</EmptyMedia>
				<EmptyTitle role="heading" aria-level={2}>
					No requests yet
				</EmptyTitle>
				<EmptyDescription>
					When someone proposes a time in your availability, or asks to join a
					session you published, it shows up here.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent className="flex-row justify-center">
				<Button asChild>
					<Link to={paths.availability}>Set your availability</Link>
				</Button>
				<Button asChild variant="outline">
					<Link to={paths.find}>Find a partner</Link>
				</Button>
			</EmptyContent>
		</Empty>
	);
}

function RequestsSkeleton() {
	return (
		<div aria-busy="true" aria-label="Loading requests" className="grid gap-3">
			<Skeleton className="h-40" />
			<Skeleton className="h-40" />
		</div>
	);
}
