-- An Owner has at most one live Availability (ADR-0008). Keep each Owner's
-- newest live Availability and soft-delete the rest, the same way the
-- Availability module deletes one: proposals keep pointing at it and
-- existing Bookings are left untouched.
UPDATE "availabilities" AS "older"
SET "deleted_at" = now(), "updated_at" = now()
WHERE "older"."deleted_at" IS NULL
	AND EXISTS (
		SELECT 1
		FROM "availabilities" AS "newer"
		WHERE "newer"."owner_id" = "older"."owner_id"
			AND "newer"."deleted_at" IS NULL
			AND ("newer"."created_at", "newer"."id") > ("older"."created_at", "older"."id")
	);--> statement-breakpoint
CREATE UNIQUE INDEX "availabilities_one_live_per_owner_idx" ON "availabilities" ("owner_id") WHERE "deleted_at" IS NULL;