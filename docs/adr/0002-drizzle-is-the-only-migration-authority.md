# Drizzle is the only migration authority

Schema changes are made in `src/db/schema.ts` and shipped as Drizzle Kit migrations under `supabase/migrations/`. Anything Drizzle can't express (the profile-provisioning trigger on `auth.users`, partial indexes) is added as reviewed custom SQL inside the same Drizzle migration history. The Supabase CLI runs the local stack but never generates or applies migrations, and nobody edits the schema in the hosted dashboard. The two tools keep separate migration histories, and alternating between them would desynchronise them.

## Consequences

- Never run `supabase db reset --remote` or `supabase migration` commands against the hosted project.
