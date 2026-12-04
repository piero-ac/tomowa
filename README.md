# Tomowa API

Tomowa is a backend API for scheduling one-to-one language-exchange sessions.

Users can publish available practice sessions, request sessions created by
other users, approve or decline requests, and manage confirmed bookings. They
can also publish a weekly Availability, so others can propose a session at
any open time within it. The project focuses on authorization, transactional
workflows, concurrency safety, and maintainable API design.

## Features

- Supabase JWT authentication
- User profiles
- Session creation, browsing, updating, and cancellation
- Session request approval, decline, and cancellation workflows
- Weekly Availabilities in the owner's time zone, with computed Openings and
  proposals that become booked sessions when approved
- Overlap-free Commitments: a person's sessions and bookings never overlap
- Transactional booking and reopening behavior
- Viewer-aware meeting-link privacy
- Cursor-paginated list endpoints
- PostgreSQL constraints and partial unique indexes
- Unit and integration tests
- OpenAPI 3.1 documentation and Swagger UI
- Password-free demo access with three seeded personas
- Guarded, repeatable demo-data reset tooling
- Local Supabase development environment

## Architecture

```text
Client / Swagger UI
        |
        v
Express REST API
        |
        +--------------------+--------------------+
        v                    v                    v
Service layer        Scheduling module    Availability module
        |            (Session and         (Availability and
        v            Session Request      window writes)
Repository layer     writes)                      |
        |                    |                    |
        +--------------------+--------------------+
        v
Drizzle ORM
        |
        v
Supabase PostgreSQL

Supabase Auth -> JWT verification -> Express authorization
```

Every write that changes a Session's or Session Request's state goes through
the Scheduling module (`src/scheduling/`, see ADR-0004). Every Availability
write goes through the Availability module (`src/availability/`, see
ADR-0007). Each of the two modules owns its transactions. Services and
repositories handle reads, listings, and profile writes. Openings are worked
out by a pure module (`src/openings/`) that both the Openings endpoint and
proposals use.

The client does not access application tables directly. Express owns the
business rules, authorization, and application database access.

## Technology

- Node.js 24
- TypeScript
- Express
- PostgreSQL
- Supabase Auth and local development stack
- Drizzle ORM and Drizzle Kit
- Zod
- Vitest and Supertest
- OpenAPI 3.1 and Swagger UI

## API documentation

Hosted demo:

- Swagger UI: <https://tomowa.onrender.com/docs/>
- OpenAPI document: <https://tomowa.onrender.com/openapi.json>
- Health check: <https://tomowa.onrender.com/health>

Local development:

- Swagger UI: `http://localhost:3001/docs/`
- OpenAPI document: `http://localhost:3001/openapi.json`
- Health check: `http://localhost:3001/health`

Most API endpoints require a Supabase access token:

```http
Authorization: Bearer <access_token>
```

See [`openapi.yaml`](openapi.yaml) for the complete API contract.

## Hosted demo

Reviewers can use `POST /api/demo/login` to sign in as one of three seeded
personas without knowing or submitting a password. The endpoint returns a
normal short-lived Supabase access token, which can be entered into Swagger's
**Authorize** dialog.

See the [hosted demo guide](docs/demo-guide.md) for the available personas and
suggested API workflows. The personas are starting states, not permission
roles; all three accounts use the same application authorization rules.

## Local development

### Requirements

- Node.js 24
- Docker Desktop
- Supabase CLI

### Installation

Install dependencies from the repository root:

```bash
npm install
```

Create the API environment file:

```bash
cp .env.example .env
```

Start Supabase from the repository root:

```bash
npm run supabase:start
npm run supabase:status
```

Use the local Supabase status output to configure `.env`. Set
`LOCAL_SEED_PASSWORD` to a password used only for the local seeded accounts.
Set `CORS_ALLOWED_ORIGINS` to a comma-separated list of browser origins that
may call the API; `.env.example` sets it to the local web app,
`http://localhost:5173`. Origins must contain only the scheme, host, and
optional port, with no path or trailing slash. An empty list disables
cross-origin browser access while still allowing same-origin and non-browser
requests. If the variable is unset, development allows only
`http://localhost:5173` and every other `NODE_ENV` allows no cross-origin
access.

API rate limiting defaults to 300 requests per IP address every 60 seconds.
Configure the window with `RATE_LIMIT_WINDOW_MS` and the request count with
`RATE_LIMIT_MAX_REQUESTS`. Demo logins are also limited to 10 per IP address
every 15 minutes; `DEMO_LOGIN_RATE_LIMIT_MAX` changes the count (the browser
suite raises it). `TRUST_PROXY_HOPS` defaults to `0` for direct local
connections and must match the hosting platform's reverse-proxy path in
production so the limiter identifies client IP addresses correctly.

Apply the migrations:

```bash
npm run db:migrate
```

Seed the local database:

```bash
npm run db:seed
```

Start the API:

```bash
npm run dev
```

The API runs at `http://localhost:3001`.

### Web app

The web app lives in the `web/` npm workspace (Vite, React, Tailwind and
shadcn/ui). Its origin, `http://localhost:5173`, must be in the API's
`CORS_ALLOWED_ORIGINS` (it is in `.env.example` and the development default),
then:

```bash
cp web/.env.example web/.env.local   # sets VITE_API_BASE_URL
npm run dev -w @tomowa/web
```

`VITE_API_BASE_URL` is read at build time. After editing `openapi.yaml`,
regenerate the web app's API types with `npm run api:types`.

## Testing

Integration tests use the local Supabase environment and reseed it before
running.

Run the complete test suite:

```bash
npm test
```

Run the complete test suite and leave local Supabase populated with the demo
showcase afterward:

```bash
npm run test:demo-ready
```

Run individual test groups:

```bash
npm run test:unit
npm run test:integration
npm run test:coverage
```

Run the API quality checks:

```bash
npm run format:check
npm run openapi:lint
npm run lint
npm run build
npm run test:typecheck
```

Run the web app's checks and screen-level tests (Vitest, React Testing Library
and MSW, no API needed):

```bash
npm run test -w @tomowa/web
npm run lint -w @tomowa/web
npm run typecheck -w @tomowa/web
npm run format:check -w @tomowa/web
```

### Browser acceptance tests

The Playwright suite in `e2e/` signs in to the web app as a demo Persona and
drives it against the real API and local Postgres. It is how the Demo Baseline
is checked from end to end.

It needs the same setup as running the apps locally: the Supabase CLI and
Docker, the local `.env` with the demo Persona passwords, migrations applied,
and the demo Auth users created (`npm run db:seed` once). Install the browser
once with `npx playwright install chromium`, then run:

```bash
npm run test:e2e
```

The command starts local Supabase if it isn't running, starts the API on
`:3001` (with the web app's origin allowed by CORS) and the web app on `:5173`,
and resets the Demo Baseline before the run. Outside CI it reuses an API or web
app already running on those ports, so make sure they are this checkout's.
The API it starts raises `DEMO_LOGIN_RATE_LIMIT_MAX` because every test signs
in; an API you started by hand keeps the default of 10 demo logins per 15
minutes, so the suite can hit `429 Too Many Requests` partway through. Stop
your own servers first, run with `CI=1 npm run test:e2e` so Playwright starts
fresh ones, or start your API with `DEMO_LOGIN_RATE_LIMIT_MAX=1000`.
`npm run test:e2e:ui` opens Playwright's UI mode.

Tests share one database. A spec file whose tests change data resets the demo
before each test with `test.beforeEach(resetDemo)` from `e2e/support/demo.ts`,
which also has the `signInAs(page, persona)` helper.

## Database migrations

Drizzle is the source of truth for application schema changes.

Generate and apply migrations with:

```bash
npm run db:generate
npm run db:migrate
```

Never run `supabase db reset --remote` against a hosted project. It can delete
the remote project data.

## Demo data reset

The reset command rebuilds only the profiles, sessions, requests,
Availabilities, and proposals belonging to the three configured demo users. It reads their existing Supabase Auth IDs
but does not create, delete, or change Auth users or passwords. It also refuses
to run if demo data is connected to a non-demo user.

Reset a local Supabase instance with:

```bash
npm run demo:reset:local
```

`npm test` reseeds the database with the integration-test baseline. Use
`npm run test:demo-ready` when you want to run every test and automatically
restore the richer demo baseline afterward.

For the hosted database, run the interactive wrapper:

```bash
npm run demo:reset:hosted
```

The wrapper asks for confirmation and invisibly reads the hosted connection
string, so the credential is not stored in the repository or shell history.
The target must match the connection hostname. Run the hosted reset manually
when the shared demo needs a clean baseline; it is not part of application
startup or deployment.

## Additional documentation

- [`docs/api.md`](docs/api.md) — API behavior and lifecycle rules
- [`docs/demo-guide.md`](docs/demo-guide.md) — reviewer walkthrough for the
  hosted demo
- [`docs/access-patterns.md`](docs/access-patterns.md) — authorization and
  transaction boundaries
- [`docs/postgres-design.md`](docs/postgres-design.md) — database design and
  constraints

## Project status

The backend is deployed with continuous integration, production-aware CORS and
rate limiting, guarded demo access, automated tests, an OpenAPI contract, and
Swagger UI. Future work is optional maintenance, observability, and incremental
hardening rather than required feature development.
