---
name: hosted-migration
description: Ship Drizzle migrations to the hosted Supabase database and demo. Use when a branch adds files under supabase/migrations/ and is about to be merged, deployed, or released.
---

# Hosted migration

Hosted migrations are applied by hand. CI migrates only its own throwaway database, and Render deploys whatever is on `main`. So the order is up to you, and the risk sits in two windows:

- **Before the migration:** hosted data can fail the migration's guards.
- **Between migrating and deploying:** the old code runs against the new schema.

You plan the run. The user runs every command that touches the hosted database. The hosted `DATABASE_URL` never enters this session, a file or shell history: commands read it with `read -rs` (see `scripts/reset-hosted-demo.zsh`).

## Steps

1. **List the pending migrations.** List the migration folders on the branch that aren't on `main` (`git diff --name-only main...<branch> -- supabase/migrations`), and read each `migration.sql` in full. Done when you can name, for every migration:
   - its **guards**: `DO $$` blocks that raise, and constraints added to existing tables;
   - its **breaking changes** for the code currently on `main`: new NOT NULL columns without defaults, dropped or renamed columns, tightened checks;
   - whether the demo reset code on the branch needs the new schema to run.

2. **Reset the demo from `main` first**, if the migrations have guards. The demo baseline is generated from the current time, so a fresh reset from the code that matches the hosted schema clears stale demo rows that might break a guard. The user runs:
   ```bash
   git switch main && npm run demo:reset:hosted
   ```
   Done when the user reports the reset succeeded.

3. **Write pre-check queries.** For every guard from step 1, write a read-only SQL query that returns the rows that would make it fail. The user runs them in the Supabase SQL editor. Done when every query returns no rows. Rows that remain belong to real users, so the user fixes them by hand: never cancel or delete them on the user's behalf. The migration only refuses; nothing is fixed automatically.

4. **Migrate, then deploy right away.** The hosted demo keeps taking writes under the old rules until the deploy, so the user reruns the step 3 queries just before migrating. Then, with the PR approved, the user applies the migrations from the branch and merges straight away:
   ```bash
   read -rs "DATABASE_URL?Hosted DATABASE_URL: " && DATABASE_URL="$DATABASE_URL" npm run db:migrate
   ```
   If step 1 found breaking changes for `main`, tell the user which endpoints fail between migrating and deploying (for example, inserts that miss a new NOT NULL column). Keep that window short. Done when the migration succeeded, Render has deployed the merge, and `https://tomowa.onrender.com/health` answers.

5. **Reset the demo with the new code**, if the migrations change what the demo baseline contains (new tables or new baseline rows). The user runs `npm run demo:reset:hosted` from the updated `main`. Done when the reset succeeds and the counts it prints include the new baseline rows.

## Recovery

If `db:migrate` fails on a guard, its error names the offending ids. Drizzle applies all pending migrations in one transaction, so the whole batch is rolled back and the schema is unchanged. Run the matching pre-check query, fix the rows by hand, and repeat step 4. Never run `supabase db reset --remote`: it wipes the hosted project.
