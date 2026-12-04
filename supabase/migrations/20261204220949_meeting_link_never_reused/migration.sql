-- Refuse to migrate while Sessions share a Meeting Link, whatever their
-- status. Nothing is changed automatically: fix the data (for example with a
-- demo reset) and rerun the migration (ADR-0009).
DO $$
DECLARE
	duplicate_count integer;
	duplicate_sessions text;
BEGIN
	SELECT count(*), string_agg(
		quote_literal("meeting_link") || ': ' || "session_ids",
		'; ' ORDER BY "meeting_link"
	)
	INTO duplicate_count, duplicate_sessions
	FROM (
		SELECT "meeting_link", string_agg("id"::text, ', ' ORDER BY "id") AS "session_ids"
		FROM "sessions"
		WHERE "meeting_link" IS NOT NULL
		GROUP BY "meeting_link"
		HAVING count(*) > 1
	) AS "duplicates";

	IF duplicate_count > 0 THEN
		RAISE EXCEPTION
			'% Meeting Link(s) are shared by more than one Session: %',
			duplicate_count, duplicate_sessions
			USING HINT = 'Remove or change these links, or demo-reset, before migrating. The migration does not change them.';
	END IF;
END $$;--> statement-breakpoint
-- A Meeting Link is never reused, even after its Session is cancelled or
-- completed (ADR-0009). NULLs are distinct, so Sessions without one don't
-- conflict.
CREATE UNIQUE INDEX "sessions_meeting_link_unique_idx" ON "sessions" ("meeting_link");
