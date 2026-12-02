import { CalendarClockIcon, CalendarXIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";

import { ApiError, type ApiSchemas } from "@/api/client";
import { useOpenings, useProposeTime } from "@/api/queries/owners";
import { paths } from "@/app/paths";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { firstNameOf } from "@/lib/people";
import { formatDate, formatTime, timeZoneCity } from "@/time-zone/time-zone";
import { useViewerTimeZone } from "@/time-zone/use-viewer-time-zone";

import {
	dayLabel,
	openingWindowDays,
	openingsByLocalDay,
} from "./opening-days";

type Availability = ApiSchemas["Availability"];

const MINUTE_MS = 60 * 1000;

/**
 * Proposing a time within one Availability: pick a day of the 4-week window,
 * a length and one of the Openings (all in the viewer's time zone, with the
 * Owner's alongside), add a note, check the summary and send.
 */
export function ProposeTimeCard({
	owner,
	availability,
}: {
	owner: ApiSchemas["PublicProfile"];
	availability: Availability;
}) {
	const { timeZone } = useViewerTimeZone();
	const openings = useOpenings(availability.availabilityId);

	return (
		<Card aria-label="Propose a time" role="region" className="gap-4 py-4">
			<CardHeader className="px-4">
				<CardTitle>
					<h2>Propose a time</h2>
				</CardTitle>
				<CardDescription>
					Times are shown in your time zone, {timeZoneCity(timeZone)}.
				</CardDescription>
			</CardHeader>
			<CardContent className="px-4">
				{openings.isPending ? (
					<div aria-label="Loading openings" className="flex flex-col gap-3">
						<Skeleton className="h-14" />
						<Skeleton className="h-11" />
						<Skeleton className="h-24" />
					</div>
				) : openings.isError ? (
					<Alert variant="destructive">
						<AlertTitle>Couldn't load the openings</AlertTitle>
						<AlertDescription>{openings.error.message}</AlertDescription>
					</Alert>
				) : openings.data.every((item) => item.startsAt.length === 0) ? (
					<NoOpeningsAtAll ownerName={firstNameOf(owner)} />
				) : (
					<ProposeTimeForm
						owner={owner}
						availability={availability}
						openings={openings.data}
						timeZone={timeZone}
					/>
				)}
			</CardContent>
		</Card>
	);
}

function NoOpeningsAtAll({ ownerName }: { ownerName: string }) {
	return (
		<Empty className="border">
			<EmptyHeader>
				<EmptyMedia variant="icon">
					<CalendarXIcon />
				</EmptyMedia>
				<EmptyTitle>No openings in the next 4 weeks</EmptyTitle>
				<EmptyDescription>
					{ownerName}'s hours are booked or too soon for now. Try another of
					their availabilities, or check back later.
				</EmptyDescription>
			</EmptyHeader>
		</Empty>
	);
}

function ProposeTimeForm({
	owner,
	availability,
	openings,
	timeZone,
}: {
	owner: ApiSchemas["PublicProfile"];
	availability: Availability;
	openings: ApiSchemas["Openings"][];
	timeZone: string;
}) {
	const ownerName = firstNameOf(owner);
	const lengths = [...availability.allowedDurations].sort((a, b) => a - b);
	const days = useMemo(
		() => openingWindowDays(new Date(), timeZone),
		[timeZone],
	);

	const [length, setLength] = useState<number>(lengths[0]!);
	const [pickedDay, setPickedDay] = useState<string>();
	const [start, setStart] = useState<string>();
	const [note, setNote] = useState("");
	const propose = useProposeTime(availability.availabilityId);

	const startsByDay = openingsByLocalDay(
		openings.find((item) => item.durationMinutes === length)?.startsAt ?? [],
		timeZone,
	);
	// Until the viewer picks a day, show the first one with Openings.
	const day =
		pickedDay ?? days.find((each) => startsByDay.has(each)) ?? days[0]!;
	const dayStarts = startsByDay.get(day) ?? [];
	// A picked start that is no longer an Opening (e.g. after a refresh) is dropped.
	const selectedStart = start && dayStarts.includes(start) ? start : undefined;

	const choose = (change: () => void) => {
		propose.reset();
		change();
	};

	const send = () => {
		if (!selectedStart) return;
		const message = note.trim();
		propose.mutate(
			{
				startsAt: selectedStart,
				durationMinutes: length,
				...(message && { message }),
			},
			{
				onError: (error) => {
					if (isOpeningTaken(error)) {
						setStart(undefined);
					}
				},
			},
		);
	};

	return (
		<div className="flex flex-col gap-5">
			<Field>
				<FieldLabel>Day</FieldLabel>
				<ToggleGroup
					type="single"
					variant="outline"
					spacing={1.5}
					aria-label="Day"
					className="w-full overflow-x-auto pb-1"
					value={day}
					onValueChange={(next) =>
						next &&
						choose(() => {
							setPickedDay(next);
							setStart(undefined);
						})
					}
				>
					{days.map((each) => {
						const label = dayLabel(each);
						return (
							<ToggleGroupItem
								key={each}
								value={each}
								aria-label={label.full}
								className="h-14 min-w-14 flex-col gap-0 leading-tight"
							>
								<span className="text-xs text-muted-foreground">
									{label.weekday}
								</span>
								<span>{label.dayOfMonth}</span>
							</ToggleGroupItem>
						);
					})}
				</ToggleGroup>
			</Field>

			<Field>
				<FieldLabel>Length</FieldLabel>
				<ToggleGroup
					type="single"
					variant="outline"
					spacing={2}
					aria-label="Length"
					className="flex-wrap"
					value={String(length)}
					onValueChange={(next) =>
						next &&
						choose(() => {
							setLength(Number(next));
							setStart(undefined);
						})
					}
				>
					{lengths.map((minutes) => (
						<ToggleGroupItem key={minutes} value={String(minutes)}>
							{minutes} min
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</Field>

			<Field>
				<FieldLabel>Openings</FieldLabel>
				{dayStarts.length > 0 ? (
					<ToggleGroup
						type="single"
						variant="outline"
						spacing={2}
						aria-label="Openings"
						className="grid w-full grid-cols-[repeat(auto-fill,minmax(104px,1fr))]"
						value={selectedStart ?? ""}
						onValueChange={(next) => choose(() => setStart(next || undefined))}
					>
						{dayStarts.map((each) => (
							<ToggleGroupItem
								key={each}
								value={each}
								className="h-auto min-h-11 flex-col gap-0 py-1.5 leading-tight"
							>
								<span>{formatTime(each, timeZone)}</span>
								{owner.timezone && (
									<span className="text-xs font-normal text-muted-foreground">
										{formatTime(each, owner.timezone)} in{" "}
										{timeZoneCity(owner.timezone)}
									</span>
								)}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				) : (
					<p className="text-sm text-muted-foreground">
						No openings this day. Try another day or a shorter length.
					</p>
				)}
			</Field>

			<Field>
				<FieldLabel htmlFor="proposal-note">
					Note to {ownerName} (optional)
				</FieldLabel>
				<Textarea
					id="proposal-note"
					placeholder="What would you like to practise?"
					maxLength={500}
					value={note}
					onChange={(event) => setNote(event.target.value)}
				/>
			</Field>

			{propose.isError && <SendError error={propose.error} />}

			{propose.isSuccess ? (
				<div className="flex flex-col gap-3">
					<Alert role="status">
						<CalendarClockIcon aria-hidden="true" />
						<AlertTitle>Request sent</AlertTitle>
						<AlertDescription>
							{ownerName} will approve or decline before it starts. You can
							Cancel Request until then.
						</AlertDescription>
					</Alert>
					<Button asChild variant="outline" size="lg" className="w-full">
						<Link to={paths.sessions}>View in Sessions</Link>
					</Button>
				</div>
			) : (
				selectedStart && (
					<div className="flex flex-col gap-3">
						<ProposalSummary
							start={selectedStart}
							minutes={length}
							timeZone={timeZone}
							ownerTimeZone={owner.timezone}
						/>
						<Button
							size="lg"
							className="w-full"
							disabled={propose.isPending}
							onClick={send}
						>
							Send request
						</Button>
					</div>
				)
			)}
		</div>
	);
}

function ProposalSummary({
	start,
	minutes,
	timeZone,
	ownerTimeZone,
}: {
	start: string;
	minutes: number;
	timeZone: string;
	ownerTimeZone: string | null;
}) {
	const end = new Date(new Date(start).getTime() + minutes * MINUTE_MS);

	return (
		<p className="flex items-start gap-2 text-sm">
			<CalendarClockIcon aria-hidden="true" className="mt-0.5 size-4" />
			<span className="flex flex-col">
				<strong className="font-medium">
					{formatDate(start, timeZone)} · {formatTime(start, timeZone)} –{" "}
					{formatTime(end, timeZone)}
				</strong>
				{ownerTimeZone && (
					<span className="text-muted-foreground">
						{formatTime(start, ownerTimeZone)} –{" "}
						{formatTime(end, ownerTimeZone)} in {timeZoneCity(ownerTimeZone)}
					</span>
				)}
			</span>
		</p>
	);
}

/** The picked time stopped being an Opening (taken, or too soon) meanwhile. */
function isOpeningTaken(error: Error) {
	return error instanceof ApiError && error.code === "not_an_opening";
}

function SendError({ error }: { error: Error }) {
	if (isOpeningTaken(error)) {
		return (
			<Alert variant="destructive">
				<AlertTitle>That time is no longer available</AlertTitle>
				<AlertDescription>
					{error.message} The openings have been refreshed: pick another time.
				</AlertDescription>
			</Alert>
		);
	}

	return (
		<Alert variant="destructive">
			<AlertTitle>Couldn't send the request</AlertTitle>
			<AlertDescription>{error.message}</AlertDescription>
		</Alert>
	);
}
