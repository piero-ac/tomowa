import {
	CalendarPlusIcon,
	CircleCheckIcon,
	TriangleAlertIcon,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";

import { ApiError, type ApiSchemas } from "@/api/client";
import { useSaveAvailability } from "@/api/queries/availabilities";
import { paths } from "@/app/paths";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
	NativeSelect,
	NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Toggle } from "@/components/ui/toggle";
import { languageOptions } from "@/lib/languages";
import { timeZoneCity } from "@/time-zone/time-zone";

import { type DraftWindow, WeeklyHoursEditor } from "./weekly-hours-editor";
import { formatHours, openMinutes, toMinutes } from "./weekly-hours";

type Availability = ApiSchemas["Availability"];
type Profile = ApiSchemas["Profile"];
type Duration = ApiSchemas["AllowedDurations"][number];

const durations: Duration[] = [30, 45, 60, 90];
const noticeOptions = [0, 2, 12, 24, 48, 72];

/** The first-time state's starting points (windows in the Owner's own time). */
const startingPoints = [
	{
		name: "Weekday evenings",
		summary: "Mon–Fri · 7:00 – 9:00 pm",
		windows: [1, 2, 3, 4, 5].map((weekday) => ({
			weekday,
			startTime: "19:00",
			endTime: "21:00",
		})),
	},
	{
		name: "Weekend mornings",
		summary: "Sat and Sun · 9:00 – 11:00 am",
		windows: [6, 7].map((weekday) => ({
			weekday,
			startTime: "09:00",
			endTime: "11:00",
		})),
	},
	{ name: "Start from scratch", summary: "Add your own windows", windows: [] },
];

interface Draft {
	windows: DraftWindow[];
	targetLanguage: string;
	helpLanguage: string;
	allowedDurations: Duration[];
	minimumNoticeHours: number;
	meetingLink: string;
	description: string;
}

function draftFrom(
	availability: Availability | null,
	profile: Profile,
	windows: Omit<DraftWindow, "id">[] = availability?.windows ?? [],
): Draft {
	return {
		windows: windows.map((w, index) => ({ ...w, id: index + 1 })),
		// A new Availability practises what the Owner can help with, with help
		// in what they're learning: the swap Find matches on.
		targetLanguage:
			availability?.targetLanguage ?? profile.nativeLanguage ?? "",
		helpLanguage: availability?.helpLanguage ?? profile.learningLanguage ?? "",
		allowedDurations: availability?.allowedDurations ?? [30, 60],
		minimumNoticeHours: availability?.minimumNoticeHours ?? 12,
		meetingLink: availability?.meetingLink ?? "",
		description: availability?.description ?? "",
	};
}

function noticeLabel(hours: number) {
	if (hours === 0) return "No notice needed";
	return hours === 1 ? "1 hour" : `${hours} hours`;
}

/**
 * The designed single-Availability editor: weekly hours plus Session details,
 * saved with "Save availability". Given no Availability it starts with the
 * first-time state's starting points and publishes a new one. A Profile
 * without a time zone blocks publishing and links to Profile.
 */
export function AvailabilityEditor({
	availability,
	profile,
}: {
	availability: Availability | null;
	profile: Profile;
}) {
	const [draft, setDraft] = useState<Draft | null>(() =>
		availability ? draftFrom(availability, profile) : null,
	);
	const [availabilityId, setAvailabilityId] = useState(
		availability?.availabilityId,
	);
	const [saved, setSaved] = useState(false);
	const save = useSaveAvailability();
	const timeZone = profile.timezone;

	const change = (patch: Partial<Draft>) => {
		setDraft((current) => current && { ...current, ...patch });
		setSaved(false);
		save.reset();
	};

	const missingTimeZone = !timeZone && (
		<Alert variant="warning">
			<TriangleAlertIcon />
			<AlertTitle>Add your time zone first</AlertTitle>
			<AlertDescription>
				Weekly hours are written in your own time zone, so we need it before you
				can publish availability.
				<Button asChild variant="outline" className="mt-2.5">
					<Link to={paths.profile}>Go to profile</Link>
				</Button>
			</AlertDescription>
		</Alert>
	);

	if (!draft) {
		return (
			<>
				{missingTimeZone}
				<Empty className="border border-dashed border-input bg-background px-5 py-8 md:p-8">
					<EmptyHeader>
						<EmptyMedia variant="icon" className="size-12">
							<CalendarPlusIcon />
						</EmptyMedia>
						<EmptyTitle>
							<h2>No weekly hours yet</h2>
						</EmptyTitle>
						<EmptyDescription>
							Pick a starting point. You can change every window afterwards.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent className="max-w-80 gap-2">
						{startingPoints.map((point) => (
							<Button
								key={point.name}
								type="button"
								variant="outline"
								disabled={!timeZone}
								className="h-auto w-full flex-col items-start gap-0.5 px-4 py-3 text-left whitespace-normal"
								onClick={() =>
									setDraft(draftFrom(null, profile, point.windows))
								}
							>
								<span>{point.name}</span>
								<span className="text-xs font-normal text-muted-foreground">
									{point.summary}
								</span>
							</Button>
						))}
					</EmptyContent>
				</Empty>
			</>
		);
	}

	const fieldErrors =
		save.error instanceof ApiError ? save.error.fieldErrors : {};
	const hasFieldErrors = Object.keys(fieldErrors).length > 0;

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!timeZone) return;
		const body = {
			targetLanguage: draft.targetLanguage,
			helpLanguage: draft.helpLanguage,
			allowedDurations: draft.allowedDurations.toSorted((a, b) => a - b),
			minimumNoticeHours: draft.minimumNoticeHours,
			meetingLink: draft.meetingLink.trim(),
			description: draft.description,
			windows: draft.windows
				.toSorted(
					(a, b) =>
						a.weekday - b.weekday ||
						toMinutes(a.startTime) - toMinutes(b.startTime),
				)
				.map(({ weekday, startTime, endTime }) => ({
					weekday,
					startTime,
					endTime,
				})),
		};
		save.mutate(
			availabilityId === undefined ? { body } : { availabilityId, body },
			{
				onSuccess: (id) => {
					setAvailabilityId(id);
					setSaved(true);
				},
			},
		);
	};

	const options = languageOptions(draft.targetLanguage, draft.helpLanguage);

	return (
		<>
			{missingTimeZone}
			<form
				noValidate
				onSubmit={submit}
				className="grid grid-cols-[repeat(auto-fit,minmax(min(320px,100%),1fr))] items-start gap-3"
			>
				<Card role="region" aria-label="Weekly hours" className="gap-4 py-4">
					<CardHeader className="px-4">
						<CardTitle className="text-base">
							<h2>Weekly hours</h2>
						</CardTitle>
						<CardDescription>
							{formatHours(openMinutes(draft.windows))} open each week
							{timeZone && ` · ${timeZoneCity(timeZone)} time`}
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-3 px-4">
						<WeeklyHoursEditor
							windows={draft.windows}
							onChange={(windows) => change({ windows })}
						/>
						<FieldError errors={messages(fieldErrors.windows)} />
					</CardContent>
				</Card>

				<Card role="region" aria-label="Session details" className="gap-4 py-4">
					<CardHeader className="px-4">
						<CardTitle className="text-base">
							<h2>Session details</h2>
						</CardTitle>
						<CardDescription>Applies to every window above.</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-col gap-5 px-4">
						<div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3">
							<LanguageField
								id="availability-target"
								label="Practise"
								value={draft.targetLanguage}
								options={options}
								errors={fieldErrors.targetLanguage}
								onChange={(targetLanguage) => change({ targetLanguage })}
							/>
							<LanguageField
								id="availability-help"
								label="Help in"
								value={draft.helpLanguage}
								options={options}
								errors={fieldErrors.helpLanguage}
								onChange={(helpLanguage) => change({ helpLanguage })}
							/>
						</div>

						<Field className="gap-2">
							<FieldLabel id="availability-lengths">
								Session lengths people can pick
							</FieldLabel>
							<div
								role="group"
								aria-labelledby="availability-lengths"
								className="flex flex-wrap gap-2"
							>
								{durations.map((minutes) => (
									<Toggle
										key={minutes}
										variant="outline"
										className="h-11 px-3.5 data-[state=on]:border-foreground"
										pressed={draft.allowedDurations.includes(minutes)}
										onPressedChange={(pressed) =>
											change({
												allowedDurations: pressed
													? [...draft.allowedDurations, minutes]
													: draft.allowedDurations.filter((d) => d !== minutes),
											})
										}
									>
										{minutes} min
									</Toggle>
								))}
							</div>
							<FieldError errors={messages(fieldErrors.allowedDurations)} />
						</Field>

						<Field className="gap-2">
							<FieldLabel htmlFor="availability-notice">
								Minimum notice
							</FieldLabel>
							<NativeSelect
								id="availability-notice"
								className="h-11 w-full"
								value={draft.minimumNoticeHours}
								aria-invalid={!!fieldErrors.minimumNoticeHours}
								aria-describedby={errorId(
									"availability-notice",
									fieldErrors.minimumNoticeHours,
								)}
								onChange={(e) =>
									change({ minimumNoticeHours: Number(e.target.value) })
								}
							>
								{[...new Set([...noticeOptions, draft.minimumNoticeHours])]
									.toSorted((a, b) => a - b)
									.map((hours) => (
										<NativeSelectOption key={hours} value={hours}>
											{noticeLabel(hours)}
										</NativeSelectOption>
									))}
							</NativeSelect>
							<FieldError
								id="availability-notice-error"
								errors={messages(fieldErrors.minimumNoticeHours)}
							/>
						</Field>

						<Field className="gap-2">
							<FieldLabel htmlFor="availability-link">Meeting link</FieldLabel>
							<Input
								id="availability-link"
								type="url"
								className="h-11"
								placeholder="https://meet.example.com/your-room"
								value={draft.meetingLink}
								aria-invalid={!!fieldErrors.meetingLink}
								aria-describedby={[
									"availability-link-hint",
									errorId("availability-link", fieldErrors.meetingLink),
								]
									.filter(Boolean)
									.join(" ")}
								onChange={(e) => change({ meetingLink: e.target.value })}
							/>
							<FieldDescription id="availability-link-hint" className="text-xs">
								Only you and the person you approve can see it.
							</FieldDescription>
							<FieldError
								id="availability-link-error"
								errors={messages(fieldErrors.meetingLink)}
							/>
						</Field>

						<Field className="gap-2">
							<FieldLabel htmlFor="availability-description">
								What to expect
							</FieldLabel>
							<Textarea
								id="availability-description"
								className="min-h-22"
								placeholder="A line or two about how you like to practise."
								value={draft.description}
								aria-invalid={!!fieldErrors.description}
								aria-describedby={errorId(
									"availability-description",
									fieldErrors.description,
								)}
								onChange={(e) => change({ description: e.target.value })}
							/>
							<FieldError
								id="availability-description-error"
								errors={messages(fieldErrors.description)}
							/>
						</Field>

						{saved && (
							<Alert role="status">
								<CircleCheckIcon />
								<AlertTitle>Availability published</AlertTitle>
								<AlertDescription>
									People can now propose times in your open hours.
								</AlertDescription>
							</Alert>
						)}
						{save.error && !hasFieldErrors && (
							<Alert variant="destructive">
								<TriangleAlertIcon />
								<AlertTitle>Couldn't save your availability</AlertTitle>
								<AlertDescription>{save.error.message}</AlertDescription>
							</Alert>
						)}
					</CardContent>
					<CardFooter className="px-4">
						<Button
							type="submit"
							className="h-11 flex-1"
							disabled={!timeZone || save.isPending}
						>
							Save availability
						</Button>
					</CardFooter>
				</Card>
			</form>
		</>
	);
}

function messages(list: string[] | undefined) {
	return list?.map((message) => ({ message }));
}

/** The ID of a field's error, for `aria-describedby`, when it has errors. */
function errorId(fieldId: string, errors: string[] | undefined) {
	return errors?.length ? `${fieldId}-error` : undefined;
}

function LanguageField({
	id,
	label,
	value,
	options,
	errors,
	onChange,
}: {
	id: string;
	label: string;
	value: string;
	options: string[];
	errors: string[] | undefined;
	onChange: (value: string) => void;
}) {
	return (
		<Field className="gap-2">
			<FieldLabel htmlFor={id}>{label}</FieldLabel>
			<NativeSelect
				id={id}
				className="h-11 w-full"
				value={value}
				aria-invalid={!!errors}
				aria-describedby={errorId(id, errors)}
				onChange={(e) => onChange(e.target.value)}
			>
				{!value && (
					<NativeSelectOption value="" disabled>
						Choose a language
					</NativeSelectOption>
				)}
				{options.map((language) => (
					<NativeSelectOption key={language} value={language}>
						{language}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<FieldError id={`${id}-error`} errors={messages(errors)} />
		</Field>
	);
}
