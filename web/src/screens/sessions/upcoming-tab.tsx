import { CalendarIcon, ClockIcon, ExternalLinkIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { toast } from "sonner";

import {
	useCancelBooking,
	useCancelSession,
	useUpcoming,
	type UpcomingItem,
} from "@/api/queries/upcoming";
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
import { Skeleton } from "@/components/ui/skeleton";
import { firstNameOf, initialsOf, nameOf } from "@/lib/people";
import { formatDate, formatTime } from "@/time-zone/time-zone";
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import { formatLanguages, formatTimeRange } from "./format";

/** Sessions → Upcoming: the viewer's Bookings and open published Sessions. */
export function UpcomingTab() {
	const upcoming = useUpcoming();
	const [cancelling, setCancelling] = useState<UpcomingItem | null>(null);

	if (upcoming.isPending) return <UpcomingSkeleton />;

	if (upcoming.error) {
		return (
			<Alert variant="destructive">
				<AlertTitle>Couldn't load your upcoming sessions</AlertTitle>
				<AlertDescription>{upcoming.error.message}</AlertDescription>
			</Alert>
		);
	}

	if (upcoming.data.length === 0) return <NothingBooked />;

	return (
		<>
			<ul aria-label="Upcoming" className="grid gap-3 desktop:grid-cols-2">
				{upcoming.data.map((item) => (
					<li key={item.session.sessionId}>
						<UpcomingCard item={item} onCancel={() => setCancelling(item)} />
					</li>
				))}
			</ul>
			<CancelDialog item={cancelling} onClose={() => setCancelling(null)} />
		</>
	);
}

function UpcomingCard({
	item,
	onCancel,
}: {
	item: UpcomingItem;
	/** Opens the Cancel Booking or Cancel Session dialog. */
	onCancel: () => void;
}) {
	const { timeZone } = useViewerTimeZone();
	const { session } = item;
	const ownerName = nameOf(session.owner);

	let heading: string;
	let initials: string;
	let badge: ReactNode;
	let origin: string | null = null;
	let actions: ReactNode;

	if (item.kind === "booking") {
		const counterpart = item.counterpart && nameOf(item.counterpart);
		heading = counterpart
			? `${session.title} with ${counterpart}`
			: session.title;
		initials = initialsOf(counterpart ?? ownerName);
		badge = <Badge>Booked</Badge>;
		if (item.approved?.fromAvailability) {
			origin =
				item.role === "owner"
					? "From your availability"
					: `From ${firstNameOf(session.owner)}'s availability`;
		}
		// Cancel Booking needs the approved request; Cancel Session doesn't.
		const canCancel = item.role === "owner" || item.approved !== null;
		actions = (
			<>
				<MeetingLinkButton href={session.meetingLink} />
				{canCancel && (
					<Button variant="outline" onClick={onCancel}>
						{item.role === "partner" ? "Cancel Booking" : "Cancel Session"}
					</Button>
				)}
			</>
		);
	} else {
		const pending = item.session.requestSummary.pending;
		heading = session.title;
		initials = initialsOf(ownerName);
		badge = (
			<Badge variant="secondary">
				Open · {pending} {pending === 1 ? "request" : "requests"}
			</Badge>
		);
		actions = (
			<>
				<MeetingLinkButton href={item.session.meetingLink} />
				<Button variant="outline" onClick={onCancel}>
					Cancel Session
				</Button>
			</>
		);
	}

	return (
		<Card className="h-full">
			<CardHeader className="flex items-center gap-3">
				<Avatar>
					<AvatarFallback>{initials}</AvatarFallback>
				</Avatar>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<CardTitle>{heading}</CardTitle>
					{item.kind === "booking" && item.role === "owner" && (
						<CardDescription>you host</CardDescription>
					)}
				</div>
				{badge}
			</CardHeader>
			<CardContent className="flex flex-col gap-2">
				<p className="flex items-center gap-2 text-sm">
					<ClockIcon
						aria-hidden="true"
						className="size-4 text-muted-foreground"
					/>
					<span>
						{formatTimeRange(
							session.startsAt,
							session.durationMinutes,
							timeZone,
						)}
					</span>
				</p>
				<div className="flex flex-wrap gap-2">
					<Badge variant="secondary">
						{formatLanguages(session.targetLanguage, session.helpLanguage)}
					</Badge>
					<Badge variant="outline">{session.durationMinutes} min</Badge>
				</div>
				{origin && (
					<p className="flex items-center gap-2 text-sm text-muted-foreground">
						<CalendarIcon aria-hidden="true" className="size-4" />
						{origin}
					</p>
				)}
			</CardContent>
			<CardFooter className="flex gap-2">{actions}</CardFooter>
		</Card>
	);
}

/**
 * Confirms Cancel Booking (the Partner) or Cancel Session (the Owner),
 * explaining what happens, then toasts the result.
 */
function CancelDialog({
	item,
	onClose,
}: {
	item: UpcomingItem | null;
	onClose: () => void;
}) {
	const { timeZone } = useViewerTimeZone();
	const cancelBooking = useCancelBooking();
	const cancelSession = useCancelSession();

	// Keep the last item while the dialog animates closed.
	const [shown, setShown] = useState(item);
	if (item && item !== shown) setShown(item);
	if (!shown) return null;

	const { session } = shown;
	const ownerName = nameOf(session.owner);
	const at = `${formatDate(session.startsAt, timeZone)} at ${formatTime(session.startsAt, timeZone)}`;
	// The Partner's Cancel Booking (which needs the approved request), else the
	// Owner's Cancel Session. Decided once; everything below follows it.
	const booking =
		shown.kind === "booking" && shown.role === "partner"
			? shown.approved
			: null;
	const isBooking = booking !== null;

	let description: string;
	let done: { title: string; description?: string };
	if (booking) {
		const availability = `${firstNameOf(session.owner)}'s availability`;
		description = booking.fromAvailability
			? `Your session with ${ownerName} on ${at} will be cancelled. That time becomes free again in ${availability}, so anyone can propose it.`
			: `You'll leave “${session.title}” with ${ownerName} on ${at}. The session opens again so other people can request it.`;
		done = {
			title: "Booking cancelled",
			description: booking.fromAvailability
				? `That time is free again in ${availability}.`
				: "The session is open for requests again.",
		};
	} else {
		const partner =
			shown.kind === "booking" && shown.counterpart
				? `, including ${nameOf(shown.counterpart)}'s booking`
				: shown.kind === "booking"
					? ", including its booking"
					: "";
		description = `“${session.title}” on ${at} will be cancelled, and so will every active request on it${partner}. This can't be undone.`;
		done = { title: "Session cancelled" };
	}

	function confirm() {
		const onSuccess = () =>
			toast.success(done.title, { description: done.description });
		const onError = (error: Error) =>
			toast.error(
				isBooking
					? "Couldn't cancel the booking"
					: "Couldn't cancel the session",
				{ description: error.message },
			);

		if (booking) {
			cancelBooking.mutate(
				{ sessionId: session.sessionId, requestId: booking.requestId },
				{ onSuccess, onError },
			);
		} else {
			cancelSession.mutate(session.sessionId, { onSuccess, onError });
		}
	}

	return (
		<AlertDialog
			open={item !== null}
			onOpenChange={(open) => !open && onClose()}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{isBooking ? "Cancel this booking?" : "Cancel this session?"}
					</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>
						{isBooking ? "Keep booking" : "Keep session"}
					</AlertDialogCancel>
					<AlertDialogAction variant="destructive" onClick={confirm}>
						{isBooking ? "Cancel Booking" : "Cancel Session"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

function MeetingLinkButton({ href }: { href: string }) {
	return (
		<Button asChild variant="outline">
			<a href={href} target="_blank" rel="noreferrer">
				<ExternalLinkIcon aria-hidden="true" />
				Meeting link
			</a>
		</Button>
	);
}

function NothingBooked() {
	return (
		<Empty className="border">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<CalendarIcon aria-hidden="true" />
				</EmptyMedia>
				<EmptyTitle role="heading" aria-level={2}>
					Nothing booked yet
				</EmptyTitle>
				<EmptyDescription>
					Approved requests become bookings. Send your first request and it will
					appear here with its meeting link.
				</EmptyDescription>
			</EmptyHeader>
			<EmptyContent>
				<Button asChild>
					<Link to={paths.find}>Find a practice partner</Link>
				</Button>
			</EmptyContent>
		</Empty>
	);
}

function UpcomingSkeleton() {
	return (
		<div
			aria-busy="true"
			aria-label="Loading upcoming sessions"
			className="grid gap-3"
		>
			<Skeleton className="h-40" />
			<Skeleton className="h-40" />
		</div>
	);
}
