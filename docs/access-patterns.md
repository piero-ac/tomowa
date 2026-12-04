# Tomowa Access Patterns

## Purpose

This document defines the MVP reads, writes, authorization checks, and
transaction boundaries that drive Tomowa's PostgreSQL and API design.

Tomowa supports one-to-one language-practice scheduling. A session is an
available time owned by one user. Other users submit requests, and the owner
may approve exactly one requester.

## Core entities

1. **Profile** — application-facing data for one Supabase Auth user.
2. **Session** — one available one-to-one practice time.
3. **Session request** — a request and its approval lifecycle.

There is no `session_attendees` table in the MVP. The approved
`session_requests` row identifies the practice partner.

## Access-pattern summary

| Endpoint                                                | Access pattern                               |
| ------------------------------------------------------- | -------------------------------------------- |
| `GET /health`                                           | Return the public API health status          |
| `POST /sessions`                                        | Create an open session owned by current user |
| `GET /sessions`                                         | List upcoming open sessions                  |
| `GET /sessions/:sessionId`                              | Get one session with viewer-aware fields     |
| `PATCH /sessions/:sessionId`                            | Update an owned active session               |
| `DELETE /sessions/:sessionId`                           | Cancel Session on an owned session           |
| `GET /sessions/:sessionId/requests`                     | List requests for an owned session           |
| `POST /sessions/:sessionId/requests`                    | Request an open session                      |
| `POST /sessions/:sessionId/requests/:requestId/approve` | Approve one request atomically               |
| `POST /sessions/:sessionId/requests/:requestId/decline` | Decline one pending request                  |
| `POST /sessions/:sessionId/requests/:requestId/cancel`  | Cancel Request or Cancel Booking             |
| `GET /me/profile`                                       | Get current user's profile                   |
| `PATCH /me/profile`                                     | Update current user's profile                |
| `GET /me/sessions-created`                              | List sessions owned by current user          |
| `GET /me/session-requests`                              | List requests made by current user           |
| `GET /me/sessions-booked`                               | List confirmed sessions for current user     |

## 1. Provision profile after signup

Trigger:

```text
AFTER INSERT ON auth.users
```

Reads:

```text
auth.users.id
selected raw_user_meta_data fields
```

Writes:

```text
one profiles row
```

Rules:

- `profiles.id` equals `auth.users.id`.
- Profile provisioning is idempotent by primary key.
- Optional or malformed user metadata must not prevent signup.
- The trigger function uses `SECURITY DEFINER`, an explicit safe search path,
  and schema-qualified names.

## 2. Create session

Inputs:

```text
authenticated user ID
validated session form data
```

Writes:

```text
one sessions row with owner_id = authenticated user ID
```

Rules:

- Start time is in the future.
- Duration is within the supported range.
- Status starts as `open`.
- Owner ID, status, and timestamps are not trusted client fields.
- Session capacity is always one and is not stored.

## 3. Browse upcoming sessions

Reads:

```text
many sessions
owner profile summary
```

Filtering:

```text
status = open
starts_at >= current timestamp
```

Ordering:

```text
starts_at ASC, id ASC
```

Open sessions have no meeting link: the owner sees `null` on their own and
everyone else gets no field (see section 4).

## 4. View one session

Reads:

```text
one session
owner profile summary
the session's Partner: requester_id of its approved request, if one exists
```

Meeting-link rule, the same for every query that returns a session
(src/visibility/meeting-link.ts):

```text
include when viewer.id = session.owner_id
OR viewer.id = the session's Partner
```

Otherwise the meeting link is omitted. An included link is `null` until the
owner adds one.

## 5. Update session

Reads:

```text
one session by id
```

Writes:

```text
session fields and updated_at
```

Rules:

- Runs in one transaction that locks the session row (`FOR UPDATE`) before
  checking any rule, so an approval cannot land between the check and the
  write.
- Caller must be the owner.
- A booked session's `starts_at` cannot be changed.
- A new `starts_at` must be in the future.
- Cancelled and completed sessions cannot be changed.
- The owner cannot have two Active Sessions at the same `starts_at`.
- Status transitions do not use this generic update path.

## 6. Cancel Session

Rules:

- Runs in one transaction that locks the session row.
- Caller must be the owner.
- Session must not have started, and must not already be cancelled or
  completed.
- An open session that never received a request is removed entirely.
- Any other session becomes `cancelled` instead of being removed.
- Cancel Session cancels every pending or approved request in the same
  transaction.

Retaining session and request rows preserves meaningful history.

## 7. List requests for a session

Reads:

```text
session
session_requests
requester profiles
```

Rules:

- Caller must be the session owner.
- Results include a public profile summary for each requester.
- Results are ordered by `created_at DESC, id DESC`.
- Cursor pagination uses `(created_at, id)`.

## 8. Request a session

Reads:

```text
session
active request for session and requester
```

Writes:

```text
one pending session_requests row
```

Rules:

- Runs in one transaction that locks the session row.
- Session exists, is `open`, and has not started.
- Requester is not the session owner.
- Requester has no existing active request for that session.
- Several different users may have pending requests for the same session.
- The database uniqueness rule is the final duplicate-request guard.

## 9. Approve request

This operation must execute in a PostgreSQL transaction.

Reads and locks:

```text
session
selected session request
other pending requests for the session
```

Transaction:

```text
BEGIN

Lock the session row
Verify caller owns the session
Lock the selected request and verify it belongs to the session
Verify session is open and has not started
Verify selected request is pending
Set selected request to approved and responded_at = now()
Set every other pending request for the session to declined
Set session status to booked and refresh updated_at

COMMIT
```

The database must enforce at most one approved request per session. A
concurrent uniqueness failure becomes `409 Conflict`.

## 10. Decline request

This operation runs in one transaction that locks the session row, then the
request row.

Rules:

- Caller owns the associated session.
- Request belongs to the session.
- Session is `open` and has not started.
- Request is currently `pending`.
- Change status to `declined` and set `responded_at`.
- Session remains `open`.

## 11. Cancel Request

This operation runs in one transaction that locks the session row, then the
request row. The cancel endpoint chooses Cancel Request or Cancel Booking from
the request's locked status: pending runs this pattern, approved runs pattern
12, and any other status is a `409 Conflict`.

Rules:

- Caller is the requester.
- Session has not started.
- Request is currently `pending`.
- Change status to `cancelled`.
- Retain the row for history.

## 12. Cancel Booking

This operation runs in one transaction that locks the session row, then the
request row.

Rules:

- Caller is the Partner.
- Request is currently `approved` and the session is `booked`.
- Session has not started.
- Mark the request `cancelled` and Reopen the session (return it to `open`)
  with no meeting link, so the next Partner gets a new one.
- The owner cannot Cancel Booking. To end it, the owner uses Cancel Session
  (pattern 6), which marks both the session and the approved request
  `cancelled`.
- Requests declined during the original approval remain declined. New requests
  may be submitted after the session reopens.

## 13. Get or update my profile

Filtering:

```text
profiles.id = authenticated user ID
```

Rules:

- Users may edit only the approved profile fields.
- IDs and timestamps are server-controlled.
- Username uniqueness is enforced by the database.

## 14. List sessions I created

Filtering:

```text
sessions.owner_id = authenticated user ID
```

Ordering:

```text
starts_at ASC, id ASC
```

Each item includes counts for pending, approved, declined, cancelled, and total
requests. The owner sees each session's private meeting link.

## 15. List requests I made

Reads:

```text
session_requests
JOIN sessions
JOIN owner profiles
```

Filtering:

```text
session_requests.requester_id = authenticated user ID
```

Results include session and owner profile details and are ordered by
`created_at DESC, id DESC` using cursor pagination. The meeting-link rule
(section 4) applies to the nested session data, so it shows only while the
viewer is the session's Partner.

## 16. List booked sessions

Return sessions where the current user is either:

```text
sessions.owner_id = authenticated user ID
```

or has:

```text
session_requests.requester_id = authenticated user ID
AND session_requests.status = approved
```

This response includes the meeting link because every returned item belongs to
the session owner or the Partner.

Ordering:

```text
starts_at ASC, id ASC
```

## Required indexes and constraints

### Profiles

- Primary key on `id`.
- Unique constraint on `username` when it is non-null.

### Sessions

- Primary key on `id`.
- Partial index on `(starts_at, id)` for browsing open sessions.
- Index on `(owner_id, starts_at, id)` for owner listings.
- Partial index on `(starts_at, id)` for booked-session listings.
- Exclusion constraint on `owner_id` and `[starts_at, ends_at)` so an owner's
  active sessions never overlap.
- Check constraint keeping `ends_at` equal to `starts_at` plus the duration.
- Check constraint requiring a duration from 15 through 120 minutes.

### Session requests

- Primary key on `id`.
- Foreign key on `session_id`.
- Foreign key on `requester_id`.
- Index on `(session_id, status)` for owner request queues.
- Index on `(requester_id, status, created_at)` for status-filtered history.
- Index on `(session_id, created_at, id)` for session request pagination.
- Index on `(requester_id, created_at, id)` for requester history pagination.
- Partial unique index allowing at most one approved request per session.
- Uniqueness rule preventing duplicate active requests by the same requester.

## MVP scope guardrails

Included:

- Public profiles required for scheduling context
- One-to-one session availability
- Multiple pending requests
- Owner approval or decline
- Exactly one Partner per session
- Cancellation with retained history
- Owner and requester session views
- Meeting-link privacy

Not included:

- Group sessions or capacity
- Direct messages
- Reviews or ratings
- Notifications
- Payments
- Recurring-session generation
- Calendar integrations
- Automatic matching or recommendations
- Enforcement of overlapping availability across sessions

## Implemented MVP behavior

```text
Create a profile automatically after signup
Create and browse one-to-one session times
Request an open session
Approve exactly one requester
Automatically decline competing pending requests
Cancel requests and bookings
List owned, requested, and booked sessions
Protect meeting links
Retain request history
Enforce authorization and concurrency rules
```
