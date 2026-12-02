import { InfoIcon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ApiError, type ApiSchemas } from "@/api/client";
import { useMyProfile, useUpdateMyProfile } from "@/api/queries/me";
import { ScreenHeader } from "@/components/layout/screen-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { browserTimeZone } from "@/time-zone/time-zone";
import { useTheme, type ThemePreference } from "@/theme/theme-provider";

import { TimeZoneCombobox } from "./time-zone-combobox";

type Profile = ApiSchemas["Profile"];
type FieldName = keyof ApiSchemas["UpdateProfileBody"];
type FieldErrors = Partial<Record<FieldName, string[]>>;

// The design's language choices. A Profile language outside this list is
// added to it so it stays selectable.
const LANGUAGES = [
	"Español",
	"English",
	"日本語",
	"Français",
	"Português",
	"Deutsch",
	"한국어",
	"中文",
];

export function ProfileScreen() {
	const profile = useMyProfile();

	return (
		<>
			<ScreenHeader
				title="Your profile"
				description="Tell people what you can help with and what you want to practise."
			/>
			{profile.data ? (
				<ProfileForm profile={profile.data} />
			) : profile.isError ? (
				<Alert variant="destructive">
					<AlertTitle>Couldn't load your profile</AlertTitle>
					<AlertDescription>{profile.error.message}</AlertDescription>
				</Alert>
			) : (
				<div className="grid gap-4 desktop:grid-cols-2">
					<Skeleton className="h-80" />
					<Skeleton className="h-80" />
				</div>
			)}
			<AppearanceCard />
		</>
	);
}

function ProfileForm({ profile }: { profile: Profile }) {
	const update = useUpdateMyProfile();
	const [speak, setSpeak] = useState(profile.nativeLanguage ?? "");
	const [learn, setLearn] = useState(profile.learningLanguage ?? "");
	const [displayName, setDisplayName] = useState(profile.displayName ?? "");
	const [username, setUsername] = useState(profile.username ?? "");
	const [bio, setBio] = useState(profile.bio ?? "");
	const [timezone, setTimezone] = useState(
		profile.timezone ?? browserTimeZone(),
	);
	const [errors, setErrors] = useState<FieldErrors>({});
	const [formError, setFormError] = useState<string | null>(null);

	const onSubmit = (event: FormEvent) => {
		event.preventDefault();
		setErrors({});
		setFormError(null);
		update.mutate(
			{
				displayName: orNull(displayName),
				username: orNull(username),
				bio: orNull(bio),
				nativeLanguage: orNull(speak),
				learningLanguage: orNull(learn),
				timezone,
			},
			{
				onSuccess: () =>
					toast.success("Profile saved", {
						description: "Your matches have been updated.",
					}),
				onError: (error) => {
					const fieldErrors = errorsByField(error);
					setErrors(fieldErrors);
					if (Object.keys(fieldErrors).length === 0) {
						setFormError(error.message);
					}
				},
			},
		);
	};

	const errorProps = (field: FieldName) => ({
		"aria-invalid": errors[field] ? true : undefined,
		"aria-describedby": errors[field] ? `${field}-error` : undefined,
	});

	return (
		<form
			onSubmit={onSubmit}
			noValidate
			className="grid items-start gap-4 desktop:grid-cols-2"
		>
			<Card role="region" aria-labelledby="languages-title">
				<CardHeader>
					<CardTitle id="languages-title" role="heading" aria-level={2}>
						Languages
					</CardTitle>
					<CardDescription>
						We use these to suggest partners who are a good swap for you.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-5">
					<LanguagePicker
						label="I speak, and can help with"
						groupLabel="I speak"
						value={speak}
						onChange={setSpeak}
						error={errors.nativeLanguage}
						errorId="nativeLanguage-error"
					/>
					<Separator />
					<LanguagePicker
						label="I want help practising"
						groupLabel="I want to practise"
						value={learn}
						onChange={setLearn}
						error={errors.learningLanguage}
						errorId="learningLanguage-error"
					/>
					<Alert role="note">
						<InfoIcon aria-hidden="true" />
						<AlertTitle>Your match</AlertTitle>
						<AlertDescription>{matchLine(speak, learn)}</AlertDescription>
					</Alert>
				</CardContent>
			</Card>

			<Card role="region" aria-labelledby="about-title">
				<CardHeader className="flex flex-row items-center gap-3">
					<Avatar className="size-10">
						<AvatarFallback>{initials(displayName || username)}</AvatarFallback>
					</Avatar>
					<div className="flex flex-col gap-1.5">
						<CardTitle id="about-title" role="heading" aria-level={2}>
							About you
						</CardTitle>
						<CardDescription>Shown on your partner card.</CardDescription>
					</div>
				</CardHeader>
				<CardContent className="flex flex-col gap-5">
					<Field data-invalid={errors.displayName ? true : undefined}>
						<FieldLabel htmlFor="profile-name">Display name</FieldLabel>
						<Input
							id="profile-name"
							value={displayName}
							onChange={(e) => setDisplayName(e.target.value)}
							autoComplete="name"
							{...errorProps("displayName")}
						/>
						<FieldErrors id="displayName-error" messages={errors.displayName} />
					</Field>
					<Field data-invalid={errors.username ? true : undefined}>
						<FieldLabel htmlFor="profile-username">Username</FieldLabel>
						<Input
							id="profile-username"
							value={username}
							onChange={(e) => setUsername(e.target.value)}
							autoComplete="username"
							{...errorProps("username")}
						/>
						<FieldErrors id="username-error" messages={errors.username} />
					</Field>
					<Field data-invalid={errors.timezone ? true : undefined}>
						<FieldLabel htmlFor="profile-timezone">Time zone</FieldLabel>
						<TimeZoneCombobox
							id="profile-timezone"
							value={timezone}
							onChange={setTimezone}
							invalid={Boolean(errors.timezone)}
							describedBy={
								errors.timezone ? "timezone-error" : "timezone-description"
							}
						/>
						<FieldDescription id="timezone-description">
							{profile.timezone
								? "Your availability and openings are shown in this time zone."
								: "We filled in your browser's time zone. Save to use it everywhere."}
						</FieldDescription>
						<FieldErrors id="timezone-error" messages={errors.timezone} />
					</Field>
					<Field data-invalid={errors.bio ? true : undefined}>
						<FieldLabel htmlFor="profile-bio">Bio</FieldLabel>
						<Textarea
							id="profile-bio"
							value={bio}
							onChange={(e) => setBio(e.target.value)}
							placeholder="A line about how you like to practise."
							{...errorProps("bio")}
						/>
						<FieldErrors id="bio-error" messages={errors.bio} />
					</Field>
					{formError && (
						<Alert variant="destructive">
							<AlertTitle>Couldn't save your profile</AlertTitle>
							<AlertDescription>{formError}</AlertDescription>
						</Alert>
					)}
				</CardContent>
				<CardFooter>
					<Button type="submit" disabled={update.isPending}>
						{update.isPending ? "Saving…" : "Save profile"}
					</Button>
				</CardFooter>
			</Card>
		</form>
	);
}

function LanguagePicker({
	label,
	groupLabel,
	value,
	onChange,
	error,
	errorId,
}: {
	label: string;
	groupLabel: string;
	value: string;
	onChange: (language: string) => void;
	error?: string[];
	errorId: string;
}) {
	const languages =
		value && !LANGUAGES.includes(value) ? [...LANGUAGES, value] : LANGUAGES;

	return (
		<Field data-invalid={error ? true : undefined}>
			<FieldLabel asChild>
				<span>{label}</span>
			</FieldLabel>
			<ToggleGroup
				type="single"
				variant="outline"
				spacing={2}
				aria-label={groupLabel}
				aria-describedby={error ? errorId : undefined}
				className="flex-wrap"
				value={value}
				// A language stays picked: clicking it again doesn't clear it.
				onValueChange={(next) => next && onChange(next)}
			>
				{languages.map((language) => (
					<ToggleGroupItem key={language} value={language}>
						{language}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<FieldErrors id={errorId} messages={error} />
		</Field>
	);
}

function FieldErrors({ id, messages }: { id: string; messages?: string[] }) {
	return (
		<FieldError id={id} errors={messages?.map((message) => ({ message }))} />
	);
}

const THEMES: { value: ThemePreference; label: string }[] = [
	{ value: "light", label: "Light" },
	{ value: "dark", label: "Dark" },
	{ value: "system", label: "System" },
];

function AppearanceCard() {
	const { preference, setPreference } = useTheme();

	return (
		<Card role="region" aria-labelledby="appearance-title">
			<CardHeader>
				<CardTitle id="appearance-title" role="heading" aria-level={2}>
					Appearance
				</CardTitle>
				<CardDescription>
					Saved on this device. System follows your device's setting.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<ToggleGroup
					type="single"
					variant="outline"
					aria-label="Theme"
					value={preference}
					onValueChange={(next) =>
						next && setPreference(next as ThemePreference)
					}
				>
					{THEMES.map(({ value, label }) => (
						<ToggleGroupItem key={value} value={value} className="px-4">
							{label}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</CardContent>
		</Card>
	);
}

function matchLine(speak: string, learn: string) {
	if (!speak || !learn) {
		return "Pick the language you speak and the one you want to practise.";
	}
	if (speak === learn) return "Pick two different languages to find a swap.";
	return `You will see people who speak ${learn} and are learning ${speak}.`;
}

function orNull(value: string) {
	const trimmed = value.trim();
	return trimmed === "" ? null : trimmed;
}

function initials(name: string) {
	return (
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part[0]?.toUpperCase())
			.join("") || "?"
	);
}

// A 400 names the fields that failed; the only 409 here is a taken username.
function errorsByField(error: Error): FieldErrors {
	if (!(error instanceof ApiError)) return {};
	if (error.status === 409) return { username: [error.message] };
	return error.fieldErrors as FieldErrors;
}
