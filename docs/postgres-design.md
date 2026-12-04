# Tomowa PostgreSQL Design

## Purpose

This document describes the implemented PostgreSQL design for Tomowa's
one-to-one language-practice scheduling workflow.

The schema is derived from:

- `docs/api.md`
- `docs/access-patterns.md`

## Architecture and ownership

```text
API client / Swagger UI
    ↓
Express API
    ↓
Drizzle ORM
    ↓
Supabase PostgreSQL
```

Supabase provides PostgreSQL and Auth. API clients do not query application
tables directly; Express owns business logic, authorization, and application
database access.

Drizzle is the application-schema and migration source of truth:

- Tables, columns, indexes, and supported constraints are declared in the
  Drizzle schema.
- Drizzle Kit generates and applies migrations.
- PostgreSQL functions, triggers, partial indexes, or other features that need
  custom SQL are committed in the same Drizzle migration history.
- Schema changes are not made manually in the hosted Supabase dashboard.
- The Supabase CLI may run the local services, but it is not a second migration
  owner. Run Drizzle migrations against the local Supabase database after the
  local stack starts.

## Database access and row-level security

Row-level security is enabled on `profiles`, `sessions`, and
`session_requests`. The MVP defines no direct client policies for those tables:
API clients authenticate with Supabase, then send the resulting access token to
Express. Express performs application authorization and accesses PostgreSQL
through its server-side database connection.

This design prevents clients using Supabase publishable credentials from
querying application tables directly. Database credentials and privileged
Supabase keys must remain server-side.

## Core tables

The implemented MVP uses:

1. `profiles`
2. `sessions`
3. `session_requests`

There is no `session_attendees` table. The single approved request identifies
the session's practice partner.

## Profiles

`profiles` stores application-facing user data. Its primary key matches the
Supabase Auth user ID.

| Column              | Type          | Nullable | Description                             |
| ------------------- | ------------- | -------: | --------------------------------------- |
| `id`                | `uuid`        |       No | PK and FK to `auth.users.id`            |
| `display_name`      | `text`        |      Yes | Public display name                     |
| `username`          | `text`        |      Yes | Optional unique handle                  |
| `bio`               | `text`        |      Yes | Short public biography                  |
| `avatar_key`        | `text`        |      Yes | Object-storage key, not a temporary URL |
| `native_language`   | `text`        |      Yes | Language the user can help with         |
| `learning_language` | `text`        |      Yes | Language the user is practicing         |
| `timezone`          | `text`        |      Yes | IANA timezone for display and input     |
| `created_at`        | `timestamptz` |       No | Creation timestamp                      |
| `updated_at`        | `timestamptz` |       No | Last application update                 |

Relationship:

```text
profiles.id → auth.users.id ON DELETE CASCADE
```

Application tables reference `profiles.id`, avoiding repeated direct coupling
to the Auth schema while retaining referential integrity.

### Profile provisioning trigger

An `AFTER INSERT` trigger on `auth.users` inserts the corresponding profile.

Implementation:

- Function is `SECURITY DEFINER`.
- Function has an explicit safe `search_path` and schema-qualified names.
- `profiles.id` is set from `NEW.id`.
- Optional metadata is copied defensively.
- Missing metadata does not fail signup.
- The trigger and function are committed in the Drizzle migration history.

The table remains defined in Drizzle. The trigger and function are tracked as
custom SQL in a Drizzle-owned migration.

## Session status

Allowed values:

```text
open
booked
completed
cancelled
```

The status is stored in a PostgreSQL enum declared through Drizzle. The
application also validates transitions.

## Sessions

Each row represents one available one-to-one practice time.

| Column             | Type            | Nullable | Description                 |
| ------------------ | --------------- | -------: | --------------------------- |
| `id`               | `uuid`          |       No | Primary key                 |
| `owner_id`         | `uuid`          |       No | FK to `profiles.id`         |
| `title`            | `text`          |       No | Session title               |
| `target_language`  | `text`          |       No | Language being practiced    |
| `help_language`    | `text`          |       No | Shared/support language     |
| `starts_at`        | `timestamptz`   |       No | Scheduled start time in UTC |
| `duration_minutes` | `integer`       |       No | Session duration            |
| `ends_at`          | `timestamptz`   |       No | Start plus duration         |
| `status`           | PostgreSQL enum |       No | Defaults to `open`          |
| `meeting_link`     | `text`          |      Yes | Private meeting URL, unique |
| `image_key`        | `text`          |      Yes | Optional object-storage key |
| `description`      | `text`          |       No | Session details             |
| `created_at`       | `timestamptz`   |       No | Creation timestamp          |
| `updated_at`       | `timestamptz`   |       No | Last update timestamp       |

Relationship:

```text
sessions.owner_id → profiles.id
```

The relationship uses `ON DELETE RESTRICT` so deleting a profile cannot
silently delete historical sessions. User deletion requires an explicit
application or administrative workflow that first handles owned records.

## Session request status

Allowed values:

```text
pending
approved
declined
cancelled
```

## Session requests

Each row records one user's request and its decision history.

| Column         | Type            | Nullable | Description           |
| -------------- | --------------- | -------: | --------------------- |
| `id`           | `uuid`          |       No | Primary key           |
| `session_id`   | `uuid`          |       No | FK to `sessions.id`   |
| `requester_id` | `uuid`          |       No | FK to `profiles.id`   |
| `status`       | PostgreSQL enum |       No | Defaults to `pending` |
| `message`      | `text`          |      Yes | Optional request note |
| `created_at`   | `timestamptz`   |       No | Request creation time |
| `responded_at` | `timestamptz`   |      Yes | Owner decision time   |
| `updated_at`   | `timestamptz`   |       No | Last state change     |

Relationships:

```text
session_requests.session_id → sessions.id ON DELETE CASCADE
session_requests.requester_id → profiles.id
```

The requester relationship uses `ON DELETE RESTRICT` until an explicit
account-deletion and anonymization workflow is implemented.

## Relationships

```text
auth.users
    1
    ↓
    1
profiles
    1 ──────────────── many sessions (owned)
    1 ──────────────── many session_requests (submitted)

sessions
    1
    ↓
    many session_requests
        └── at most one approved row
```

## Constraints

PostgreSQL protects structural integrity even if a future code path bypasses a
Scheduling rule check (ADR-0003, ADR-0004).

Required constraints:

```text
profiles.id PRIMARY KEY
profiles.id FOREIGN KEY → auth.users.id ON DELETE CASCADE

sessions.id PRIMARY KEY
sessions.owner_id FOREIGN KEY → profiles.id ON DELETE RESTRICT
sessions.duration_minutes BETWEEN 15 AND 120
active sessions start on a quarter hour (epoch mod 900 = 0) and last a multiple of 15 minutes
sessions.ends_at = starts_at + duration_minutes
active sessions of one owner never overlap (exclusion constraint)

session_requests.id PRIMARY KEY
session_requests.session_id FOREIGN KEY → sessions.id ON DELETE CASCADE
session_requests.requester_id FOREIGN KEY → profiles.id ON DELETE RESTRICT
```

`sessions_quarter_hour_check` deliberately covers Active Sessions (`open` and
`booked`) only. Cancelled and completed Sessions keep whatever start and
duration they had, so history from before the quarter-hour rule (ADR-0005) is
never rejected, and the constraint could be added without rewriting past rows.

### Exactly one Partner per session

Use a partial unique index:

```sql
CREATE UNIQUE INDEX session_requests_one_approved_idx
ON session_requests (session_id)
WHERE status = 'approved';
```

This is the final concurrency guard when two approval attempts race.

### Duplicate active requests

Prevent more than one active request from the same user for the same session:

```sql
CREATE UNIQUE INDEX session_requests_one_active_per_user_idx
ON session_requests (session_id, requester_id)
WHERE status IN ('pending', 'approved');
```

Declined or cancelled history does not prevent a future request if the session
becomes open again.

The rule that an owner cannot request their own session depends on another
table's value and belongs in the transactional Scheduling logic.

### One Booking per meeting link

A meeting link belongs to one Booking and is never reused (ADR-0009). The
unique index covers every status, so a link used by a cancelled or completed
session is still taken:

```sql
CREATE UNIQUE INDEX sessions_meeting_link_unique_idx
ON sessions (meeting_link);
```

Sessions without a link (`NULL`) never conflict. Scheduling maps a violation
(`23505`) to `409`.

### Overlapping active sessions

Prevent an owner's active sessions from overlapping (ADR-0005). Ranges are
half-open, so back-to-back sessions are allowed. `ends_at` is stored because
an exclusion constraint can't compute it, and a check constraint keeps it equal
to `starts_at + duration_minutes`:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

ALTER TABLE sessions ADD CONSTRAINT sessions_owner_active_range_excl
EXCLUDE USING gist (
  owner_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status IN ('open', 'booked'));
```

Drizzle can't declare exclusion constraints, so this one lives only in the
`sessions_never_overlap` migration. Scheduling checks the rule first and maps a
violation (`23P01`) to `409`. Cancelled and completed sessions never conflict.

## Indexes

### Browse open sessions

Query:

```sql
SELECT ...
FROM sessions
WHERE status = 'open'
  AND starts_at >= NOW()
ORDER BY starts_at ASC, id ASC;
```

Partial index:

```text
sessions(starts_at, id) WHERE status = open
```

### Sessions owned by one user

```text
sessions(owner_id, starts_at, id)
```

### Booked sessions

```text
sessions(starts_at, id) WHERE status = booked
```

### Requests for a session

```text
session_requests(session_id, status)
session_requests(session_id, created_at, id)
```

### Requests made by one user

```text
session_requests(requester_id, status, created_at)
session_requests(requester_id, created_at, id)
```

## Approval transaction

Approving a request is atomic:

```text
BEGIN

Lock session row
Verify caller is owner
Lock selected request and verify it belongs to the session
Verify session status is open and it has not started
Verify selected request is pending
Approve selected request and set responded_at
Decline all other pending requests and set responded_at
Set session status to booked
Refresh updated_at values

COMMIT
```

The partial unique index prevents two approved rows even under concurrency. A
uniqueness conflict maps to an application `409 Conflict`; the mapping from
index name to domain message lives only in the Scheduling module.

## Lock order

Every Scheduling write (publish, update, request, approve, Decline, Cancel
Request, Cancel Booking, Cancel Session) runs in one transaction. Every write
on an existing session locks the session row first (`FOR UPDATE`), then the
session request row if there is one. The order never changes, which rules out
deadlocks between writes.

## Cancellation transactions

All three end in the same `cancelled` status (ADR-0003). Each is refused once
the session has started.

### Cancel Request

In one transaction, after locking the session and then the request and
checking the requester and that the request is pending, update only that
request to `cancelled`.

### Cancel Booking

In one transaction:

```text
approved request → cancelled
booked future session → open
```

Previously declined requests remain historical. New requests may be created.

### Cancel Session

In one transaction (an open session that never received a request is removed
instead):

```text
session → cancelled
pending or approved requests → cancelled
```

## Meeting-link privacy

The meeting link is stored on `sessions.meeting_link`. It is `NULL` until the
owner adds one to a booked session, and Reopen clears it (ADR-0009).
Availabilities have no meeting link.

Repositories may project `meeting_link` along with the session's Partner
(`partnerIdOfSession()` in `src/lib/partner-relation.ts`). Whether a viewer sees
it is decided in one place, `meetingLinkFor` in `src/visibility/meeting-link.ts`,
which every session mapper uses. The link is included when:

```text
viewer.id = sessions.owner_id
```

or the viewer is the session's current Partner:

```text
session_requests.session_id = sessions.id
AND session_requests.requester_id = viewer.id
AND session_requests.status = approved
```

For those viewers it is the link, or `null` until the owner adds one. For
anyone else, including a former Partner, the `meetingLink` field is absent.
See `docs/api.md` and `docs/access-patterns.md`.

## Time handling

- Store `starts_at` as `timestamptz`.
- Interpret API timestamps as ISO 8601 values with offsets.
- Store a user's preferred IANA timezone on `profiles` for display and input.
- Store duration explicitly rather than relying on a product-wide constant.
- Cursor pagination uses `(starts_at, id)` for stable ordering.

The MVP does not prevent owners or requesters from creating overlapping
sessions. That rule can be added once product behavior is validated.

## Image storage

Profile avatars and optional session images store object keys, not image bytes,
credentials, or temporary presigned URLs.

Possible key shapes:

```text
profile-images/<userId>/<uuid>.<extension>
session-images/<userId>/<uuid>.<extension>
```

Object cleanup requires a separate application workflow and is not performed
automatically by PostgreSQL foreign keys.

## Migration workflow

Run commands from the repository root:

```text
Edit src/db/schema.ts
    ↓
npm run db:generate
    ↓
Inspect generated SQL and metadata
    ↓
Add reviewed custom SQL when needed
    ↓
Apply to local Supabase with npm run db:migrate
    ↓
Reset/recreate locally and verify
    ↓
Commit schema plus migration artifacts
```

Commit:

```text
src/db/schema.ts
drizzle.config.ts
Drizzle-generated SQL
Drizzle migration metadata and snapshots
custom trigger/function/index SQL in migration history
```

Do not use manual hosted-dashboard edits as schema history. Do not alternate
between Drizzle Kit and Supabase CLI migration runners without an explicit
integration design; they maintain different migration histories.

## Module responsibilities

```text
Reads:                     Writes that change Session or Session Request state:

Route                      Route
    ↓                          ↓
Controller                 Controller
    ↓                          ↓
Service                    Scheduling
    ↓                          ↓
Repository                 Drizzle/PostgreSQL
    ↓
Drizzle/PostgreSQL
```

Services and repositories own reads and listings: queries, joins, and
pagination. They do not depend on Express request or response objects.

The Scheduling module (`src/scheduling/`, ADR-0004) owns every write that
changes a Session's or Session Request's state. It talks to the database
directly. It owns the transactions, row locking, state-transition rules,
authorization decisions, and the translation of partial-unique-index
violations into `409 Conflict`. It returns rows; controllers map them to DTOs.

Profile writes still go through the profile service and repository.

## Final design summary

- Supabase provides Auth and PostgreSQL.
- Express verifies identity and owns application authorization.
- Drizzle is the sole application migration authority.
- Profiles mirror Supabase Auth identities through a provisioning trigger.
- Sessions represent individual one-to-one time slots.
- Multiple users may request a session, but only one request may be approved.
- Transactions and partial unique indexes protect approval concurrency.
- Request history is retained.
- Meeting links are visible only to the owner and the current Partner, and each Booking has its own.
