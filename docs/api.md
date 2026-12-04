# Tomowa API

## Overview

Tomowa exposes a REST API built with Express and TypeScript.

Tomowa is a one-to-one language-practice scheduling product. A session owner
publishes an available time, other users may request that time, and the owner
approves or declines those requests. Exactly one requester may be approved for
a session. An owner may instead offer a weekly Availability, within which other
users propose a time; an approved proposal becomes a booked session (see
[Availability](#availability)).

Supabase provides authentication. The Express API verifies Supabase access-token
JWTs and uses the verified `sub` claim as the application user ID.

Base URL:

```text
/api
```

Every endpoint below is under `/api` except the health check, which is served
at `/health` (not `/api/health`). The OpenAPI document (`/openapi.json`) and
Swagger UI (`/docs/`) are also outside `/api`.

## Authentication

All endpoints require authentication unless explicitly marked public.

Protected requests must include:

```http
Authorization: Bearer <supabase_access_token>
```

After verification, the authenticated user ID is available as:

```ts
req.user.id;
```

Only permanent authenticated users may participate in the MVP. Anonymous
Supabase users are not accepted.

## Authorization rules

| Action                       | Permission                              |
| ---------------------------- | --------------------------------------- |
| Health check                 | Public                                  |
| Demo login                   | Public                                  |
| Browse and view sessions     | Any authenticated user                  |
| Create a session             | Any authenticated user                  |
| Edit an active session       | Session owner only                      |
| Cancel Session               | Session owner only                      |
| Request a session            | Any authenticated user except its owner |
| Cancel Request (pending)     | Requester only                          |
| Approve or Decline a request | Session owner only                      |
| Cancel Booking (approved)    | Partner only                            |
| View a meeting link          | Session owner or Partner                |
| View or edit a profile       | As specified by the profile endpoint    |
| Browse and view Availability | Any authenticated user                  |
| View Availability Openings   | Any authenticated user                  |
| Create an Availability       | Any user whose Profile has a time zone  |
| Edit or delete Availability  | Availability owner only                 |
| View an Availability's link  | Availability owner only                 |
| Propose within Availability  | Any authenticated user except its owner |
| View or Decline proposals    | Availability owner only                 |
| Cancel Request on a proposal | Requester only                          |

## Models

### Profile

```ts
interface Profile {
	userId: string;
	displayName: string | null;
	username: string | null;
	bio: string | null;
	avatarKey: string | null;
	nativeLanguage: string | null;
	learningLanguage: string | null;
	timezone: string | null;
	createdAt: string;
	updatedAt: string;
}
```

### Session

Each session represents one available one-to-one practice time.

```ts
type SessionStatus = "open" | "booked" | "completed" | "cancelled";

interface Session {
	sessionId: string;
	ownerId: string;
	title: string;
	targetLanguage: string;
	helpLanguage: string;
	startsAt: string;
	durationMinutes: number;
	status: SessionStatus;
	imageKey: string | null;
	description: string;
	meetingLink?: string | null;
	createdAt: string;
	updatedAt: string;
}
```

One rule decides who sees `meetingLink`, on every endpoint that returns a
session, including sessions nested in session requests: the session's owner and
its current Partner (ADR-0009). For them it is the link, or `null` until the
owner adds one. For anyone else, including a former Partner and a requester
whose request is pending, the field is left out entirely.

### Session request

```ts
type SessionRequestStatus = "pending" | "approved" | "declined" | "cancelled";

interface SessionRequest {
	requestId: string;
	// Null on a proposal until it is approved.
	sessionId: string | null;
	// Set on a proposal within an Availability, null otherwise.
	availabilityId: string | null;
	proposedStartsAt: string | null;
	proposedDurationMinutes: number | null;
	requesterId: string;
	status: SessionRequestStatus;
	message: string | null;
	createdAt: string;
	respondedAt: string | null;
	updatedAt: string;
}
```

## Session lifecycle

```text
open ────────> booked
  │               │
  └───────────────┴───────────> cancelled

completed (reserved; no automatic transition yet)
```

- New sessions start as `open`.
- Approving a request changes the session to `booked`.
- A booked session's start time and duration cannot be edited.
- An owner may Cancel Session before it starts.
- If the Partner cancels the Booking (Cancel Booking) before the session
  starts, the approved request becomes `cancelled`. A published session is
  Reopened (returns to `open`) without its meeting link; a session that came
  from an Availability is
  cancelled and its time is free again.
- The `completed` status is reserved in the schema, but the API does not
  currently transition sessions to it automatically.

## Request lifecycle

```text
pending ─────> approved
   │
   ├─────────> declined
   └─────────> cancelled
```

- Multiple users may have pending requests for one open session.
- A user may not request their own session.
- A user may not have more than one active request for the same session.
- Exactly one request may be approved.
- Approval automatically declines every other pending request, and every
  pending proposal in the owner's Availabilities that overlaps the new
  Booking.
- Approve and Decline are allowed only while the session is open and has not
  started.
- A requester may Cancel Request only before the session starts.
- Declined and cancelled requests are retained as history. Requests declined
  when a Booking was made stay declined if the session is later Reopened.

## Endpoints

The endpoint summary below describes the implemented MVP API. The OpenAPI
document at `openapi.yaml` is the authoritative machine-readable contract and
is available through Swagger UI at `/docs/` when the API runs.

### `GET /health`

Public health check. Served at `/health`, outside the `/api` base URL.

### `POST /demo/login`

Public. Signs in as one of the three demo Personas without a password and
returns a short-lived Supabase access token to use as the bearer token (for
example through Swagger's **Authorize** dialog).

Request:

```json
{
	"role": "owner"
}
```

`role` is `owner`, `requester` or `other`. Response: `200 OK` with `role`,
`accessToken` and `expiresAt` (Unix epoch seconds).

- Returns `404` when demo access is disabled on the server.
- Returns `503` when Supabase cannot sign the Persona in.
- Has its own stricter rate limit (`429`).

See the [hosted demo guide](demo-guide.md) for what each Persona starts with.

### `POST /sessions`

Create an open session. `ownerId` comes from `req.user.id` and must never be
accepted from the client as trusted input. A new session has no meeting link;
supplying one is a `400`. The owner adds it with `PATCH /sessions/:sessionId`
once the session is booked (ADR-0009).

Request:

```json
{
	"title": "Japanese Conversation",
	"targetLanguage": "Japanese",
	"helpLanguage": "English",
	"startsAt": "2030-08-15T18:00:00Z",
	"durationMinutes": 30,
	"description": "Practice speaking Japanese."
}
```

Response: `201 Created`

```json
{
	"sessionId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### `GET /sessions`

List upcoming sessions. Open sessions have no meeting link, so the owner sees
`meetingLink: null` on their own and everyone else gets no field.

Query parameters:

| Parameter | Description               |
| --------- | ------------------------- |
| `limit`   | Maximum number of results |
| `cursor`  | Opaque pagination cursor  |

The default browse view returns upcoming `open` sessions ordered by
`startsAt`, then `sessionId`. Sessions created from an Availability (by
approving a proposal) are left out: they are never listed here and cannot be
requested.

### `GET /sessions/:sessionId`

View one session. `meetingLink` follows the [session](#session) rule.

### `PATCH /sessions/:sessionId`

Update a session. Owner only.

- Open and booked sessions may be edited by their owner.
- Neither `startsAt` nor `durationMinutes` can be changed after the session
  becomes `booked` (`409`), including when an approval lands at the same
  moment as the update.
- A new `startsAt` must be in the future.
- An owner's Commitments (their Active Sessions, plus Bookings where they are
  the Partner) cannot overlap (`409`). Back-to-back sessions are fine, and a
  session never conflicts with itself.
- Cancelled and completed sessions cannot be edited.
- `meetingLink` can be set, changed or cleared (`null`) only while the session
  is booked and hasn't started (`409` otherwise).
- A meeting link is never reused: setting one that any other session has
  used, even a cancelled or completed one, is a `409` (ADR-0009).
- Status changes use their dedicated workflows rather than arbitrary patches.

### `DELETE /sessions/:sessionId`

Cancel Session. Owner only.

An open session that never received a request is removed entirely. Any other
session is instead marked `cancelled`, and its pending or approved requests are
cancelled in the same transaction. A session cannot be cancelled after it has
started, or once it is already cancelled or completed.

### `GET /sessions/:sessionId/requests`

List requests submitted for a session. Only the session owner may access this
endpoint. Results include a public requester profile summary and use cursor
pagination ordered by request creation time and request ID.

### `POST /sessions/:sessionId/requests`

Request an open session.

Request:

```json
{
	"message": "I would like to practice conversational Japanese."
}
```

Rules:

- Session must exist, be open, and not have started.
- Owner cannot request their own session (`403`).
- Requester cannot already have an active request for the session (`409`).
- The session cannot overlap one of the requester's Commitments (`409`).
  Pending requests are not Commitments, so a requester may hold several
  pending requests that overlap each other.

Response: `201 Created`

### `POST /sessions/:sessionId/requests/:requestId/approve`

Approve a pending request. Session owner only.

- The session must be open and not have started.
- The request must belong to the session (`404` otherwise) and be pending.
- The session cannot overlap one of the requester's Commitments, which they
  may have gained since requesting (`409`). If two owners approve the same
  requester at once for overlapping sessions, exactly one succeeds.

Approval is transactional: approve the selected request, mark the session
`booked`, decline all other pending requests, and decline the owner's pending
proposals (in any of their Availabilities) that overlap the new Booking, all
atomically. If two approvals race, exactly one succeeds and the other gets
`409`.

### `POST /sessions/:sessionId/requests/:requestId/decline`

Decline a pending request. Session owner only.

- The session must be open and not have started.
- The request must belong to the session (`404` otherwise) and be pending.

Only the declined request changes; the session and other requests are
unaffected.

### `POST /sessions/:sessionId/requests/:requestId/cancel`

Cancel Request or Cancel Booking. Requester only. The API picks the action from
the request's current status, so clients don't need to check it first:

- A pending request runs Cancel Request: only that request is cancelled and
  the session is unaffected.
- An approved request runs Cancel Booking: the request is cancelled. A
  published session is Reopened without its meeting link; a session that came
  from an Availability is
  cancelled and its time is free again. Requests declined when the Booking
  was made stay declined.
- Either action is refused once the session has started (`409`).
- A declined or already cancelled request cannot be cancelled (`409`).
- The session owner cannot cancel a Booking through this endpoint. To end a
  Booking, the owner uses Cancel Session (`DELETE /sessions/:sessionId`).

### `GET /me/profile`

Return the authenticated user's profile.

### `PATCH /me/profile`

Update editable fields on the authenticated user's profile. Identity and
ownership fields cannot be changed.

### `GET /me/sessions-created`

List sessions owned by the authenticated user, soonest start first, including their
request summary and private meeting link (`null` until added).

### `GET /me/availabilities`

Return the authenticated user's own Availability, if they have one that is not
deleted, as a list of at most one. See
[Availability](#availability).

### `GET /me/session-requests`

List requests made by the authenticated user, newest first, joined with session
and owner details.

### `GET /me/requests-to-review`

List every pending Session Request awaiting the authenticated user's decision
as Owner whose time has not started, soonest start first: requests to join
their published Sessions (`kind: "join"`) and proposals within their
Availabilities, including deleted ones (`kind: "proposal"`). Each item carries
the Requester's public profile and the `sessionId` or `availabilityId` to
Approve or Decline it through. The response is `{ items, total }` and is not
paginated.

### `GET /me/sessions-booked`

List upcoming booked sessions in start-time order where the authenticated user
is either the owner or the Partner. These results include the
meeting link (`null` until added). Each Booking also carries `partner` (the holder of its approved
Session Request, same shape as `owner`), `approvedRequestId` and
`fromAvailability`.

## Availability

An Availability is an Owner's recurring weekly hours for one Target Language
and Help Language, written in the Owner's Profile time zone. It holds:

- weekly windows: a weekday plus a local start and end time on quarter hours,
  never crossing midnight;
- the session lengths a Requester may propose (some of 30, 45, 60 and 90
  minutes);
- a minimum notice in hours;
- a description.

An Availability has no Meeting Link: each Booking made from it gets its own,
added by the Owner after approval (ADR-0009).

An Owner has at most one Availability (ADR-0008): creating a second one returns
`409` until they delete the first. An Owner needs a time zone on their Profile
to create one. Editing or deleting
an Availability leaves existing Bookings and pending proposals untouched. A
deleted Availability leaves every listing and accepts no new proposals, but
its pending proposals can still be approved, declined or cancelled.

### Openings

An Opening is a start time and allowed length within an Availability at which
a Session could be proposed. It is on a quarter hour inside a weekly window,
ends by that window's end, meets the Owner's minimum notice, is no more than
4 weeks ahead, and does not overlap any of the Owner's Commitments. Openings
are worked out on each request, not stored.

### Proposal lifecycle

A proposal is a Session Request within an Availability: it carries a proposed
start and duration and has no Session until it is approved.

- **Propose:** a user other than the Owner proposes a time. It must be an
  Opening and must not overlap the Requester's own Commitments (`409`
  otherwise). A Requester may hold at most 3 pending proposals with one Owner.
  Pending proposals are not Commitments, so they may overlap each other.
- **Approve:** the Owner approves a pending proposal before its time. This
  creates a booked Session at the proposed time with the Availability's
  languages and description and no meeting link yet (the Owner adds one with
  `PATCH /sessions/:sessionId`), makes the Requester its Partner,
  and declines the Owner's other pending proposals that overlap it. The
  Session is unlisted: it never appears in `GET /sessions`.
- **Decline:** the Owner declines a pending proposal before its time.
- **Cancel:** the Requester runs Cancel Request on their own pending proposal
  before its time. After approval, the Partner ends it with Cancel Booking on
  the new Session (`POST /sessions/:sessionId/requests/:requestId/cancel`),
  which cancels that Session and frees its time.

Whenever the Owner gains a Commitment (publishing, rescheduling or booking a
session, or approving a proposal), their pending proposals that overlap it are
declined.

### Availability endpoints

Request and response fields are in Swagger UI (`/docs/`) and `openapi.yaml`.

- `GET /availabilities`: browse other Owners' Availabilities, optionally
  filtered by Target Language and Help Language.
- `POST /availabilities`: create your Availability. `409` if you already have
  one.
- `GET /availabilities/:availabilityId`: view one Availability.
- `PATCH /availabilities/:availabilityId`: update an Availability. Owner only.
- `DELETE /availabilities/:availabilityId`: delete an Availability. Owner only.
- `GET /availabilities/:availabilityId/openings`: list the Openings for each
  allowed length.
- `GET /availabilities/:availabilityId/requests`: list proposals. Owner only.
- `POST /availabilities/:availabilityId/requests`: propose a time.
- `POST /availabilities/:availabilityId/requests/:requestId/approve`: approve
  a proposal. Owner only.
- `POST /availabilities/:availabilityId/requests/:requestId/decline`: decline
  a proposal. Owner only.
- `POST /availabilities/:availabilityId/requests/:requestId/cancel`: cancel
  your own pending proposal. Requester only.
- `GET /me/availabilities`: your own Availability, as a list of at most one.
- `GET /owners`: list other Owners with a matching Availability, one entry
  per Owner with their public Profile and a summary of their Availability
  (languages, weekdays, allowed lengths, minimum notice) in a list of one. It
  takes the same language filters as `GET /availabilities` and pages by
  Owner.
- `GET /owners/:ownerId/availabilities`: one Owner's public Profile and their
  live Availability, in a list of at most one.
  `404` for an unknown Owner.

## Error responses

### `400 Bad Request`

Malformed input or validation failure.

### `401 Unauthorized`

Missing, malformed, expired, anonymous, or otherwise invalid access token.

```json
{
	"message": "Authentication required."
}
```

### `403 Forbidden`

The user is authenticated but does not own or control the resource, or is
requesting their own session. The message says who is allowed to act, for
example `"Only the session owner can decline requests."`.

### `404 Not Found`

The requested resource does not exist or is intentionally hidden from the
caller.

### `409 Conflict`

A valid request conflicts with current state. Examples include:

- Acting on a session that has already started: `"Session has already started."`
- Requesting, approving, or declining on a session that isn't open:
  `"Session is not open."`
- Approving, declining, or cancelling a request that isn't pending, for example
  `"Only pending requests can be declined."`
- Requesting a session twice
- Approving a request after another request was approved
- A time that overlaps one of a person's Commitments, when creating, editing,
  requesting, approving or proposing, for example
  `"You already have an active session during this time."`
- Editing the start time or duration of a booked session
- Editing or cancelling a cancelled or completed session
- Setting a meeting link that another session has used:
  `"This meeting link was already used for another session."`

Every partial-unique-index or exclusion-constraint violation is returned as
`409` with a domain message, never as a raw database error.

A few conflicts also carry a stable `code` so clients can react without
matching the message. Proposing a time that is not, or is no longer, an
Opening returns:

```json
{
	"message": "That time is not an Opening.",
	"code": "not_an_opening"
}
```

### `413 Payload Too Large`

The JSON request body exceeds 100 KB.

```json
{
	"message": "Request body is too large."
}
```

### `429 Too Many Requests`

The client has exceeded the rate limit. Every `/api` route shares one limit
per client IP (300 requests per minute unless the server configures
otherwise), and `POST /api/demo/login` also has a stricter limit of its own
(10 attempts per 15 minutes). The `RateLimit` and `RateLimit-Policy` response
headers describe the limit.

```json
{
	"message": "Too many requests. Please try again later."
}
```

### `500 Internal Server Error`

Unexpected server failure. Internal details are not returned to clients.

### `503 Service Unavailable`

Returned by `POST /api/demo/login` when Supabase cannot sign the Persona in.

```json
{
	"message": "Demo login is temporarily unavailable."
}
```
