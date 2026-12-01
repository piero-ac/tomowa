# A person's Commitments never overlap, enforced by an exclusion constraint

An Owner could publish Sessions at 10:00 and 10:05 because the only guard was a partial unique index on `(owner_id, starts_at)`, which compares start times and ignores duration. We replaced it with a rule over a person's Commitments: the Active Sessions they own and the Bookings in which they are the Partner. Commitments never overlap, using half-open ranges `[start, end)` so back-to-back Sessions are allowed. Starts and durations fall on quarter hours. The scheduling module checks the rule under its locks first (ADR-0004). A Postgres exclusion constraint (`btree_gist`) on the owner and time range of Active Sessions is the final guard against two writes racing. A violation maps to `409 Conflict`.

## Considered Options

- **Keep the unique start-time index and add a fixed grid only**: rejected because a 15-minute grid still allows 10:00–11:00 alongside 10:15–10:45.
- **Application checks only**: rejected because concurrent publishes would race, and ADR-0003 keeps database constraints as the final guard.

## Consequences

- Sessions store `ends_at` alongside `duration_minutes`, because `timestamptz + interval` is not immutable and so cannot appear in the constraint expression.
- The constraint covers an Owner's own Sessions only. Overlap with Bookings where the person is the Partner spans two tables, so only the scheduling module's check enforces it. That check must be serialised per person (for example by locking the person's Profile row), or two Owners approving the same Requester at once could double-book them.
- Pending Session Requests are not Commitments and never block anything.
- The migration fails if existing Active Sessions overlap or start off a quarter hour. Hosted demo data is fixed by a demo reset before deploying, not by cancelling Sessions automatically.
