import "dotenv/config";

import { createClient } from "@supabase/supabase-js";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";

import {
	availabilities,
	availabilityWindows,
	profiles,
	sessionRequests,
	sessions,
} from "../db/schema.js";
import { personaEmails } from "../config/demo-personas.js";
import { sessionEndsAt } from "../lib/session-time.js";

const seedEnvSchema = z.object({
	DATABASE_URL: z.url(),
	SUPABASE_URL: z.url(),
	SUPABASE_LOCAL_SECRET_KEY: z.string().trim().min(1),
	LOCAL_SEED_PASSWORD: z.string().min(8),
});

const result = seedEnvSchema.safeParse(process.env);

if (!result.success) {
	console.error("Invalid seed configuration:", z.flattenError(result.error));
	process.exit(1);
}

const seedEnv = result.data;

function assertLocalUrl(value: string, name: string) {
	const hostname = new URL(value).hostname;

	if (hostname !== "localhost" && hostname !== "127.0.0.1") {
		throw new Error(`${name} must point to localhost.`);
	}
}

assertLocalUrl(seedEnv.DATABASE_URL, "DATABASE_URL");
assertLocalUrl(seedEnv.SUPABASE_URL, "SUPABASE_URL");

const databaseClient = postgres(seedEnv.DATABASE_URL, {
	max: 1,
});

const db = drizzle({
	client: databaseClient,
});

const supabaseAdmin = createClient(
	seedEnv.SUPABASE_URL,
	seedEnv.SUPABASE_LOCAL_SECRET_KEY,
	{
		auth: {
			autoRefreshToken: false,
			persistSession: false,
		},
	},
);

const seedUsers = [
	{
		email: personaEmails.owner,
		displayName: "Session Owner",
		timezone: "America/New_York",
	},
	{
		email: personaEmails.requester,
		displayName: "Session Requester",
		timezone: "Asia/Tokyo",
	},
	{
		email: personaEmails.other,
		displayName: "Other User",
		timezone: "Europe/Madrid",
	},
] as const;

const seededSessionIds = [
	"10000000-0000-4000-8000-000000000001",
	"10000000-0000-4000-8000-000000000002",
];

const seededAvailabilityId = "11000000-0000-4000-8000-000000000001";

// Session starts fall on quarter hours (ADR-0005), so seed them on the hour.
function dateAtUtcHourAfterDays(days: number, hour: number) {
	const date = new Date();

	date.setUTCDate(date.getUTCDate() + days);
	date.setUTCHours(hour, 0, 0, 0);

	return date;
}

async function seed() {
	const { data: existingUsersData, error: listUsersError } =
		await supabaseAdmin.auth.admin.listUsers({
			page: 1,
			perPage: 1000,
		});

	if (listUsersError) {
		throw listUsersError;
	}

	const existingUsers = new Map(
		existingUsersData.users.map((user) => [user.email, user]),
	);

	const userIds = new Map<string, string>();

	for (const seedUser of seedUsers) {
		const existingUser = existingUsers.get(seedUser.email);

		if (existingUser) {
			const { error } = await supabaseAdmin.auth.admin.updateUserById(
				existingUser.id,
				{
					password: seedEnv.LOCAL_SEED_PASSWORD,
					email_confirm: true,
					user_metadata: {
						display_name: seedUser.displayName,
					},
				},
			);

			if (error) {
				throw error;
			}

			userIds.set(seedUser.email, existingUser.id);
			continue;
		}

		const { data, error } = await supabaseAdmin.auth.admin.createUser({
			email: seedUser.email,
			password: seedEnv.LOCAL_SEED_PASSWORD,
			email_confirm: true,
			user_metadata: {
				display_name: seedUser.displayName,
			},
		});

		if (error) {
			throw error;
		}

		userIds.set(seedUser.email, data.user.id);
	}

	const ownerId = userIds.get(personaEmails.owner);
	const seededUserIds = [...userIds.values()];

	if (!ownerId || seededUserIds.length !== seedUsers.length) {
		throw new Error("Seed users were not created.");
	}

	await db
		.update(profiles)
		.set({ username: null })
		.where(inArray(profiles.id, seededUserIds));

	for (const seedUser of seedUsers) {
		const userId = userIds.get(seedUser.email);

		if (!userId) {
			throw new Error(`Seed user ID is missing for ${seedUser.email}.`);
		}

		const updatedProfiles = await db
			.update(profiles)
			.set({
				displayName: seedUser.displayName,
				username: null,
				bio: null,
				avatarKey: null,
				nativeLanguage: null,
				learningLanguage: null,
				timezone: seedUser.timezone,
				updatedAt: new Date(),
			})
			.where(eq(profiles.id, userId))
			.returning({ id: profiles.id });

		if (updatedProfiles.length !== 1) {
			throw new Error(`Seed profile is missing for ${seedUser.email}.`);
		}
	}

	await db.delete(sessions).where(inArray(sessions.ownerId, seededUserIds));
	// Proposals keep their Availability from being deleted.
	await db
		.delete(sessionRequests)
		.where(
			inArray(
				sessionRequests.availabilityId,
				db
					.select({ id: availabilities.id })
					.from(availabilities)
					.where(inArray(availabilities.ownerId, seededUserIds)),
			),
		);
	await db
		.delete(availabilities)
		.where(inArray(availabilities.ownerId, seededUserIds));

	await db.insert(sessions).values([
		{
			id: seededSessionIds[0],
			ownerId,
			title: "Japanese Conversation Practice",
			targetLanguage: "Japanese",
			helpLanguage: "English",
			startsAt: dateAtUtcHourAfterDays(1, 18),
			durationMinutes: 30,
			endsAt: sessionEndsAt(dateAtUtcHourAfterDays(1, 18), 30),
			status: "open",
			meetingLink: "https://example.test/meeting/japanese",
			imageKey: null,
			description: "Practice conversational Japanese together.",
		},
		{
			id: seededSessionIds[1],
			ownerId,
			title: "Spanish Speaking Practice",
			targetLanguage: "Spanish",
			helpLanguage: "English",
			startsAt: dateAtUtcHourAfterDays(2, 18),
			durationMinutes: 45,
			endsAt: sessionEndsAt(dateAtUtcHourAfterDays(2, 18), 45),
			status: "open",
			meetingLink: "https://example.test/meeting/spanish",
			imageKey: null,
			description: "A relaxed Spanish conversation session.",
		},
	]);

	// Weekday evenings in the owner's time zone (America/New_York).
	await db.insert(availabilities).values({
		id: seededAvailabilityId,
		ownerId,
		targetLanguage: "Japanese",
		helpLanguage: "English",
		meetingLink: "https://example.test/meeting/japanese-weekly",
		description: "Weekly Japanese practice on weekday evenings.",
		allowedDurations: [30, 60],
		minimumNoticeHours: 12,
	});
	await db.insert(availabilityWindows).values(
		[1, 2, 3, 4, 5].map((weekday) => ({
			availabilityId: seededAvailabilityId,
			weekday,
			startMinute: 18 * 60,
			endMinute: 21 * 60,
		})),
	);

	console.log("Local database seeded successfully.");
	console.log(`Users: ${seedUsers.map((user) => user.email).join(", ")}`);
}

try {
	await seed();
} finally {
	await databaseClient.end();
}
