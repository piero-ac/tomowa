-- Sessions store their end so ranges can be compared (ADR-0005). Backfill
-- existing rows before making the column required.
ALTER TABLE "sessions" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
UPDATE "sessions" SET "ends_at" = "starts_at" + make_interval(mins => "duration_minutes");--> statement-breakpoint
ALTER TABLE "sessions" ALTER COLUMN "ends_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_ends_at_check" CHECK ("ends_at" = "starts_at" + make_interval(mins => "duration_minutes"));--> statement-breakpoint
-- Refuse to migrate while an Owner's Active Sessions overlap. Nothing is
-- cancelled automatically: fix the data (for example with a demo reset) and
-- rerun the migration (ADR-0005).
DO $$
DECLARE
	overlap_count integer;
	overlap_pairs text;
BEGIN
	SELECT count(*), string_agg(a."id"::text || ' & ' || b."id"::text, ', ' ORDER BY a."starts_at")
	INTO overlap_count, overlap_pairs
	FROM "sessions" a
	JOIN "sessions" b
		ON a."owner_id" = b."owner_id"
		AND a."id" < b."id"
		AND a."starts_at" < b."ends_at"
		AND b."starts_at" < a."ends_at"
	WHERE a."status" IN ('open', 'booked')
		AND b."status" IN ('open', 'booked');

	IF overlap_count > 0 THEN
		RAISE EXCEPTION
			'% pair(s) of Active Sessions of the same Owner overlap: %',
			overlap_count, overlap_pairs
			USING HINT = 'Move, cancel, or demo-reset these Sessions before migrating. The migration does not change them.';
	END IF;
END $$;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;--> statement-breakpoint
-- Replaces the unique start-time index: same-start Sessions overlap too.
-- Drizzle can't declare exclusion constraints, so this one is only here and
-- in no snapshot, and later generated migrations leave it alone.
DROP INDEX "sessions_owner_active_start_unique_idx";--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_owner_active_range_excl" EXCLUDE USING gist ("owner_id" WITH =, tstzrange("starts_at", "ends_at", '[)') WITH &&) WHERE ("status" IN ('open', 'booked'));
