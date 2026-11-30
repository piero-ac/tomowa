CREATE TABLE "availabilities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" uuid NOT NULL,
	"target_language" text NOT NULL,
	"help_language" text NOT NULL,
	"meeting_link" text NOT NULL,
	"description" text NOT NULL,
	"allowed_durations" integer[] DEFAULT '{30,60}'::integer[] NOT NULL,
	"minimum_notice_hours" integer DEFAULT 12 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "availabilities_allowed_durations_check" CHECK (cardinality("allowed_durations") > 0 AND "allowed_durations" <@ ARRAY[30, 45, 60, 90]),
	CONSTRAINT "availabilities_minimum_notice_hours_check" CHECK ("minimum_notice_hours" BETWEEN 0 AND 168)
);
--> statement-breakpoint
CREATE TABLE "availability_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"availability_id" uuid NOT NULL,
	"weekday" smallint NOT NULL,
	"start_minute" smallint NOT NULL,
	"end_minute" smallint NOT NULL,
	CONSTRAINT "availability_windows_weekday_check" CHECK ("weekday" BETWEEN 1 AND 7),
	CONSTRAINT "availability_windows_minutes_check" CHECK ("start_minute" >= 0 AND "start_minute" < "end_minute" AND "end_minute" <= 1440 AND "start_minute" % 15 = 0 AND "end_minute" % 15 = 0)
);
--> statement-breakpoint
CREATE INDEX "availabilities_live_created_at_id_idx" ON "availabilities" ("created_at","id") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "availabilities_owner_created_at_id_idx" ON "availabilities" ("owner_id","created_at","id");--> statement-breakpoint
CREATE INDEX "availability_windows_availability_id_idx" ON "availability_windows" ("availability_id");--> statement-breakpoint
ALTER TABLE "availabilities" ADD CONSTRAINT "availabilities_owner_id_profiles_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "profiles"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "availability_windows" ADD CONSTRAINT "availability_windows_availability_id_availabilities_id_fkey" FOREIGN KEY ("availability_id") REFERENCES "availabilities"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Windows of one Availability never overlap; touching windows are fine.
-- Drizzle can't declare exclusion constraints, so this one is only here and
-- in no snapshot. btree_gist was enabled by `*_sessions_never_overlap`.
ALTER TABLE "availability_windows" ADD CONSTRAINT "availability_windows_no_overlap_excl" EXCLUDE USING gist ("availability_id" WITH =, "weekday" WITH =, int4range("start_minute", "end_minute", '[)') WITH &&);--> statement-breakpoint
ALTER TABLE "public"."availabilities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "public"."availability_windows" ENABLE ROW LEVEL SECURITY;
