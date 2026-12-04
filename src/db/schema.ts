import { sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	integer,
	pgEnum,
	smallint,
	pgTable,
	text,
	timestamp,
	uuid,
	check,
	index,
	uniqueIndex,
} from "drizzle-orm/pg-core";

export const sessionStatusEnum = pgEnum("session_status", [
	"open",
	"booked",
	"completed",
	"cancelled",
]);

export const sessionRequestStatusEnum = pgEnum("session_request_status", [
	"pending",
	"approved",
	"declined",
	"cancelled",
]);

export const profiles = pgTable("profiles", {
	id: uuid("id").primaryKey(),
	displayName: text("display_name"),
	username: text("username").unique(),
	bio: text("bio"),
	avatarKey: text("avatar_key"),
	nativeLanguage: text("native_language"),
	learningLanguage: text("learning_language"),
	timezone: text("timezone"),
	createdAt: timestamp("created_at", {
		withTimezone: true,
	})
		.defaultNow()
		.notNull(),
	updatedAt: timestamp("updated_at", {
		withTimezone: true,
	})
		.defaultNow()
		.notNull(),
});

export const sessions = pgTable(
	"sessions",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		ownerId: uuid("owner_id")
			.notNull()
			.references(() => profiles.id, {
				onDelete: "restrict",
			}),
		title: text("title").notNull(),
		targetLanguage: text("target_language").notNull(),
		helpLanguage: text("help_language").notNull(),
		startsAt: timestamp("starts_at", {
			withTimezone: true,
		}).notNull(),
		durationMinutes: integer("duration_minutes").notNull(),
		// Always written with startsAt and durationMinutes, so the overlap
		// constraint can compare ranges (ADR-0005).
		endsAt: timestamp("ends_at", {
			withTimezone: true,
		}).notNull(),
		status: sessionStatusEnum("status").default("open").notNull(),
		// Added by the Owner once the Session is booked (ADR-0009).
		meetingLink: text("meeting_link"),
		imageKey: text("image_key"),
		description: text("description").notNull(),
		// Set when the Session was created by approving a proposal (ADR-0006).
		// Such a Session is unlisted: never browsed, never requested directly.
		availabilityId: uuid("availability_id").references(
			(): AnyPgColumn => availabilities.id,
			{ onDelete: "restrict" },
		),
		createdAt: timestamp("created_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
	},
	(table) => [
		check(
			"sessions_duration_minutes_check",
			sql`${table.durationMinutes} BETWEEN 15 AND 120`,
		),
		// Active Sessions start and last in quarter hours (ADR-0005). Uses the
		// epoch, not the minute field, which depends on the connection's time
		// zone. Cancelled and completed Sessions keep whatever they had.
		check(
			"sessions_quarter_hour_check",
			sql`${table.status} NOT IN ('open', 'booked') OR (mod(extract(epoch from ${table.startsAt})::numeric, 900) = 0 AND ${table.durationMinutes} % 15 = 0)`,
		),
		check(
			"sessions_ends_at_check",
			sql`${table.endsAt} = ${table.startsAt} + make_interval(mins => ${table.durationMinutes})`,
		),
		// An Owner's Active Sessions never overlap (ADR-0005). Drizzle can't
		// declare exclusion constraints, so
		// `sessions_owner_active_range_excl` lives only in the migration
		// `*_sessions_never_overlap`.
		index("sessions_open_starts_at_id_idx")
			.on(table.startsAt, table.id)
			.where(sql`${table.status} = 'open'`),

		index("sessions_owner_starts_at_id_idx").on(
			table.ownerId,
			table.startsAt,
			table.id,
		),

		index("sessions_booked_starts_at_id_idx")
			.on(table.startsAt, table.id)
			.where(sql`${table.status} = 'booked'`),

		// A Meeting Link is never reused, even after its Session is cancelled
		// or completed (ADR-0009). Sessions without a link don't conflict.
		uniqueIndex("sessions_meeting_link_unique_idx").on(table.meetingLink),
	],
);

export const sessionRequests = pgTable(
	"session_requests",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		// Null on a proposal until it is approved (ADR-0006).
		sessionId: uuid("session_id").references(() => sessions.id, {
			onDelete: "cascade",
		}),
		requesterId: uuid("requester_id")
			.notNull()
			.references(() => profiles.id, {
				onDelete: "restrict",
			}),
		status: sessionRequestStatusEnum("status").default("pending").notNull(),
		message: text("message"),
		createdAt: timestamp("created_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		respondedAt: timestamp("responded_at", {
			withTimezone: true,
		}),
		updatedAt: timestamp("updated_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		// A proposal within an Availability (ADR-0006): set together, or all
		// null on a request for a published Session.
		availabilityId: uuid("availability_id").references(
			(): AnyPgColumn => availabilities.id,
			{ onDelete: "restrict" },
		),
		proposedStartsAt: timestamp("proposed_starts_at", {
			withTimezone: true,
		}),
		proposedDurationMinutes: integer("proposed_duration_minutes"),
	},
	(table) => [
		// A request on a published Session; a pending or declined proposal
		// with no Session; an approved proposal linked to the Session its
		// approval created; or a cancelled proposal, linked to its Session
		// only if it was approved before Cancel Booking or Cancel Session.
		check(
			"session_requests_shape_check",
			sql`(${table.availabilityId} IS NULL AND ${table.proposedStartsAt} IS NULL AND ${table.proposedDurationMinutes} IS NULL AND ${table.sessionId} IS NOT NULL) OR (${table.availabilityId} IS NOT NULL AND ${table.proposedStartsAt} IS NOT NULL AND ${table.proposedDurationMinutes} IS NOT NULL AND ((${table.status} IN ('pending', 'declined') AND ${table.sessionId} IS NULL) OR (${table.status} = 'approved' AND ${table.sessionId} IS NOT NULL) OR ${table.status} = 'cancelled'))`,
		),
		check(
			"session_requests_proposed_time_check",
			sql`${table.proposedStartsAt} IS NULL OR (mod(extract(epoch from ${table.proposedStartsAt})::numeric, 900) = 0 AND ${table.proposedDurationMinutes} % 15 = 0)`,
		),
		uniqueIndex("session_requests_one_approved_idx")
			.on(table.sessionId)
			.where(sql`${table.status} = 'approved'`),

		uniqueIndex("session_requests_one_active_per_user_idx")
			.on(table.sessionId, table.requesterId)
			.where(sql`${table.status} IN ('pending', 'approved')`),

		index("session_requests_session_status_idx").on(
			table.sessionId,
			table.status,
		),

		index("session_requests_requester_status_idx").on(
			table.requesterId,
			table.status,
			table.createdAt,
		),

		index("session_requests_session_created_at_id_idx").on(
			table.sessionId,
			table.createdAt,
			table.id,
		),

		index("session_requests_requester_created_at_id_idx").on(
			table.requesterId,
			table.createdAt,
			table.id,
		),

		index("session_requests_availability_created_at_id_idx")
			.on(table.availabilityId, table.createdAt, table.id)
			.where(sql`${table.availabilityId} IS NOT NULL`),
	],
);

export const availabilities = pgTable(
	"availabilities",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		ownerId: uuid("owner_id")
			.notNull()
			.references(() => profiles.id, {
				onDelete: "restrict",
			}),
		targetLanguage: text("target_language").notNull(),
		helpLanguage: text("help_language").notNull(),
		description: text("description").notNull(),
		allowedDurations: integer("allowed_durations")
			.array()
			.default(sql`'{30,60}'`)
			.notNull(),
		minimumNoticeHours: integer("minimum_notice_hours").default(12).notNull(),
		createdAt: timestamp("created_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		updatedAt: timestamp("updated_at", {
			withTimezone: true,
		})
			.defaultNow()
			.notNull(),
		// Soft delete: proposals keep pointing at a deleted Availability.
		deletedAt: timestamp("deleted_at", {
			withTimezone: true,
		}),
	},
	(table) => [
		check(
			"availabilities_allowed_durations_check",
			sql`cardinality(${table.allowedDurations}) > 0 AND ${table.allowedDurations} <@ ARRAY[30, 45, 60, 90]`,
		),
		check(
			"availabilities_minimum_notice_hours_check",
			sql`${table.minimumNoticeHours} BETWEEN 0 AND 168`,
		),
		index("availabilities_live_created_at_id_idx")
			.on(table.createdAt, table.id)
			.where(sql`${table.deletedAt} IS NULL`),
		index("availabilities_owner_created_at_id_idx").on(
			table.ownerId,
			table.createdAt,
			table.id,
		),
		// An Owner has at most one live Availability (ADR-0008).
		uniqueIndex("availabilities_one_live_per_owner_idx")
			.on(table.ownerId)
			.where(sql`${table.deletedAt} IS NULL`),
	],
);

/**
 * A weekly window of an Availability, in the Owner's local time. Times are
 * minutes after local midnight (0 to 1440), so a window never crosses
 * midnight. Windows of one Availability never overlap: the exclusion
 * constraint `availability_windows_no_overlap_excl` lives only in the
 * migration `*_availability`, because Drizzle can't declare it.
 */
export const availabilityWindows = pgTable(
	"availability_windows",
	{
		id: uuid("id").defaultRandom().primaryKey(),
		availabilityId: uuid("availability_id")
			.notNull()
			.references(() => availabilities.id, {
				onDelete: "cascade",
			}),
		// ISO weekday: 1 is Monday, 7 is Sunday.
		weekday: smallint("weekday").notNull(),
		startMinute: smallint("start_minute").notNull(),
		endMinute: smallint("end_minute").notNull(),
	},
	(table) => [
		check(
			"availability_windows_weekday_check",
			sql`${table.weekday} BETWEEN 1 AND 7`,
		),
		check(
			"availability_windows_minutes_check",
			sql`${table.startMinute} >= 0 AND ${table.startMinute} < ${table.endMinute} AND ${table.endMinute} <= 1440 AND ${table.startMinute} % 15 = 0 AND ${table.endMinute} % 15 = 0`,
		),
		index("availability_windows_availability_id_idx").on(table.availabilityId),
	],
);

export type InsertSession = typeof sessions.$inferInsert;
export type SelectSession = typeof sessions.$inferSelect;
export type InsertProfile = typeof profiles.$inferInsert;
export type SelectProfile = typeof profiles.$inferSelect;
export type InsertSessionRequest = typeof sessionRequests.$inferInsert;
export type SelectSessionRequest = typeof sessionRequests.$inferSelect;
export type InsertAvailability = typeof availabilities.$inferInsert;
export type SelectAvailability = typeof availabilities.$inferSelect;
export type InsertAvailabilityWindow = typeof availabilityWindows.$inferInsert;
export type SelectAvailabilityWindow = typeof availabilityWindows.$inferSelect;
