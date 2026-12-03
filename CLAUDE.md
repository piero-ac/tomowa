## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (`piero-ac/tomowa`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default triage vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Running the apps locally

Needs local Supabase running (`npm run supabase:status`; start with `npm run supabase:start`).

1. Fresh demo data (integration tests reseed the DB): `npm run demo:reset:local`
2. API on :3001. The local `.env` sets `CORS_ALLOWED_ORIGINS` without the web origin, so pass it in:
   `CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173 npm run dev`
3. Web app on :5173 (needs `web/.env.local`; copy `web/.env.example` if missing):
   `npm run dev -w @tomowa/web -- --port 5173 --strictPort`

Run both servers in the background. Sign in at http://localhost:5173 with a demo Persona (`owner`, `requester`, `other`). See README "Web app" for more.
