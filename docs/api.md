# Tomowa API

## Overview

Tomowa exposes a REST API built with Express and TypeScript.

Tomowa is a one-to-one language-practice scheduling product. A session owner
publishes an available time, other users may request that time, and the owner
approves or declines those requests. Exactly one requester may be approved for
a session.

Supabase provides authentication. The Express API verifies Supabase access-token
JWTs and uses the verified `sub` claim as the application user ID.

Base URL:

```text
/api
```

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
	meetingLink?: string;
	createdAt: string;
	updatedAt: string;
}
```

`meetingLink` is omitted unless the viewer is the owner or the approved
requester.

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
- A booked session's time cannot be edited.
- An owner may Cancel Session before it starts.
- If the Partner cancels the Booking (Cancel Booking) before the session
  starts, the approved request becomes `cancelled` and the session is Reopened
  (returns to `open`).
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
- Approval automatically declines every other pending request.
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

Public health check.

### `POST /sessions`

Create an open session. `ownerId` comes from `req.user.id` and must never be
accepted from the client as trusted input.

Request:

```json
{
	"title": "Japanese Conversation",
	"targetLanguage": "Japanese",
	"helpLanguage": "English",
	"startsAt": "2030-08-15T18:00:00Z",
	"durationMinutes": 30,
	"meetingLink": "https://meet.google.com/example",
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

List upcoming sessions. Meeting links are never included.

Query parameters:

| Parameter | Description               |
| --------- | ------------------------- |
| `limit`   | Maximum number of results |
| `cursor`  | Opaque pagination cursor  |

The default browse view returns upcoming `open` sessions ordered by
`startsAt`, then `sessionId`.

### `GET /sessions/:sessionId`

View one session. Include `meetingLink` only when the authenticated viewer is
the owner or the Partner.

### `PATCH /sessions/:sessionId`

Update a session. Owner only.

- Open and booked sessions may be edited by their owner.
- `startsAt` cannot be changed after the session becomes `booked`, including
  when an approval lands at the same moment as the update.
- A new `startsAt` must be in the future.
- An owner's Commitments (their Active Sessions, plus Bookings where they are
  the Partner) cannot overlap (`409`). Back-to-back sessions are fine, and a
  session never conflicts with itself.
- Cancelled and completed sessions cannot be edited.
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
`booked`, and decline all other pending requests atomically. If two approvals
race, exactly one succeeds and the other gets `409`.

### `POST /sessions/:sessionId/requests/:requestId/decline`

Decline a pending request. Session owner only.

- The session must be open and not have started.
- The request must belong to the session (`404` otherwise) and be pending.
- The session cannot overlap one of the requester's Commitments, which they
  may have gained since requesting (`409`). If two owners approve the same
  requester at once for overlapping sessions, exactly one succeeds.

### `POST /sessions/:sessionId/requests/:requestId/cancel`

Cancel Request or Cancel Booking. Requester only. The API picks the action from
the request's current status, so clients don't need to check it first:

- A pending request runs Cancel Request: only that request is cancelled and
  the session is unaffected.
- An approved request runs Cancel Booking: the request is cancelled and the
  session is Reopened. Requests declined when the Booking was made stay
  declined.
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

List sessions owned by the authenticated user, newest first, including their
request summary and private meeting link.

### `GET /me/session-requests`

List requests made by the authenticated user, newest first, joined with session
and owner details.

### `GET /me/sessions-booked`

List upcoming booked sessions in start-time order where the authenticated user
is either the owner or the Partner. These results include the
meeting link.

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
- Two Active Sessions with the same owner and start time
- Editing the time of a booked session
- Editing or cancelling a cancelled or completed session

Every partial-unique-index violation is returned as `409` with a domain
message, never as a raw database error.

### `500 Internal Server Error`

Unexpected server failure. Internal details are not returned to clients.
