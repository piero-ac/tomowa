# The approved Session Request is the Booking

A Session always has capacity one, so there is no attendees table and no stored capacity. The single approved Session Request *is* the Booking and identifies the Partner. "At most one approved request per Session" and "at most one active request per Requester per Session" are enforced by partial unique indexes, which are the final guard when approvals race; the service-layer checks and row locks are the first line. A uniqueness violation maps to `409 Conflict`.

## Considered Options

- **A `session_attendees` table**: rejected for the MVP because it duplicates the approved request and needs its own consistency rules. Group Sessions would require revisiting this decision.

## Consequences

- **The history does not record who ended a Session Request.** A Cancel Request, a Cancel Booking, and the requests swept up by a Cancel Session all end in the same `cancelled` status, so the history can't tell "the Requester left" from "the Owner cancelled the Session". This is accepted for the MVP because notifications and reputation are out of scope. Supporting either feature requires recording the cancelling party (a distinct status or a `cancelled_by` column) first.
