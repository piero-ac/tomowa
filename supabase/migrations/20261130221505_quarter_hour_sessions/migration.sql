-- Refuse to migrate while Active Sessions sit off the quarter-hour grid.
-- Nothing is cancelled automatically: fix the data (for example with a demo
-- reset) and rerun the migration (ADR-0005).
DO $$
DECLARE
	off_grid_count integer;
	off_grid_ids text;
BEGIN
	SELECT count(*), string_agg("id"::text, ', ' ORDER BY "starts_at")
	INTO off_grid_count, off_grid_ids
	FROM "sessions"
	WHERE "status" IN ('open', 'booked')
		AND NOT (
			mod(extract(epoch from "starts_at")::numeric, 900) = 0
			AND "duration_minutes" % 15 = 0
		);

	IF off_grid_count > 0 THEN
		RAISE EXCEPTION
			'% Active Session(s) start or last off the quarter-hour grid: %',
			off_grid_count, off_grid_ids
			USING HINT = 'Move, cancel, or demo-reset these Sessions before migrating. The migration does not change them.';
	END IF;
END $$;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_quarter_hour_check" CHECK ("status" NOT IN ('open', 'booked') OR (mod(extract(epoch from "starts_at")::numeric, 900) = 0 AND "duration_minutes" % 15 = 0));
