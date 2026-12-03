# An Owner has one Availability

An Owner has at most one live Availability, with one Target Language and Help Language pair. They can edit it or delete it, and after deleting it they can create a new one. Creating a second one returns `409`, and a partial unique index on the Owner over Availabilities that are not deleted enforces it in the database too. We reversed the earlier choice to allow several because the web app has to show an Owner's hours in one place. With several Availabilities, an Owner page needed tabs, Find showed one Owner with several badges, and Requesters had to pick one before they saw any Openings. One weekly schedule per person matches how people describe when they are free.

## Considered Options

- **Keep several Availabilities per Owner** (the choice in spec #68): rejected because of the UI cost above, and because nothing in the domain needs two schedules from one person.
- **Enforce the rule only in the Availability module**: rejected because two first Availabilities created at once can both pass the check. The index is the final guard, as for Session Requests (ADR-0003), and the module translates its violation to the same `409`.
- **One Availability with several language pairs**: rejected for now. The language pair stays on the Availability, so an Owner who wants a different pair edits it.

## Consequences

- Editing an Availability still leaves existing Bookings and pending proposals untouched: anything booked before a schedule change still happens, and only new proposals use the new hours.
- Deleting is a soft delete, as before. A deleted Availability's pending proposals can still be approved, declined or cancelled, and still count toward the 3-pending limit with that Owner.
- The read endpoints keep their list shapes (`GET /api/owners`, `GET /api/owners/{ownerId}/availabilities`, `GET /api/me/availabilities`); each list now holds at most one Availability per Owner.
- The migration that adds the index keeps each Owner's newest live Availability and soft-deletes the rest.
