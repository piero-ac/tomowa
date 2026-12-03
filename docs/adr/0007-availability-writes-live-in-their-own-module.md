# Availability writes live in their own module that owns its transactions

Creating, updating and deleting an Availability goes through the `src/availability/` module. Like `src/scheduling/` (ADR-0004), it breaks on purpose from the controller → service → repository layering. Each verb runs in one transaction, applies its rules once and throws the existing `AppError` subclasses directly. We did this because every Availability write has to be atomic with a check made under a lock. Create reads the Owner's Profile time zone under a share lock, because windows are in local time and mean nothing without one. Update replaces the whole set of windows, which must never be seen half-written. Update and delete lock the Availability row, which is the same row `propose` locks, so a proposal can't land on an Availability that is being changed or deleted. Splitting that between a service and repository transactions would bring back the problems ADR-0004 removed.

## Considered Options

- **Put Availability writes in `src/scheduling/`**: rejected because they are not Session or Session Request writes, so ADR-0004 doesn't require it, and Scheduling would grow a second, unrelated aggregate.
- **Keep the layers, with the repository opening the transaction**: rejected because the rules (time zone required, only the Owner may change it, 404 for a deleted Availability) would sit in the service while the locks sit in the repository, as they did for Sessions before ADR-0004.

## Consequences

- There are now two transactional write modules: `src/scheduling/` for Sessions and Session Requests, and `src/availability/` for Availabilities and their windows. Don't write either kind of row anywhere else.
- Availability listings and lookups stay in the services and repositories.
- Locks follow the documented order: Profiles by id, then Availability, then Session, then Session Request.
- The module is tested through its verbs against local Postgres, not with mocked repositories.

## Amendment: the module owns what an Availability means

The Availability module owns what an Availability means, not only its writes. That covers changing it, how it is read for working out Openings, and what Session an approved proposal becomes. `loadForOpenings` loads an Availability, its windows, its Owner's time zone and notice, and the Owner's Commitments into the input the pure Openings module takes. Browsing Openings and `propose` both call it, so they can't disagree about what is an Opening. Given a caller's transaction, it runs inside it and takes the shared Availability lock, step 2 of the lock order. `sessionForApprovedProposal` gives the booked Session an approved proposal becomes: the Availability's languages and description (but no Meeting Link: see ADR-0009), the `<Target Language> practice` title, the proposed start and duration, and the link back to the Availability. `approveProposal` checks Commitments against it and only saves it. Scheduling still writes every Session and Session Request (ADR-0004); it asks this module what an Availability allows.
