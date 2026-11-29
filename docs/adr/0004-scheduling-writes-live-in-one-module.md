# Scheduling writes live in one module that owns its transactions

Every write that changes a Session's or a Session Request's state goes through the `src/scheduling/` module: publish, update, Cancel Session, request, approve, Decline, Cancel Request, and Cancel Booking. This breaks on purpose from the controller → service → repository layering used everywhere else. Each verb runs in one transaction that locks the Session row first and then the Session Request row, applies the domain rules once, writes, translates partial-unique-index violations into `409 Conflict`, and throws the existing `AppError` subclasses directly. We did this because the rules had split into two patterns. Some transitions decided under a lock inside repository transactions and returned outcome unions for the service to translate. Others checked rules in the service against unlocked reads and then made a conditional write. The "Session is open and hasn't started" rule was repeated in four places, and services had to know Postgres index names.

This is where ADR-0003's "service-layer checks and row locks" now live. The partial unique indexes remain the final guard.

## Considered Options

- **Keep the layers and make every repository write lock and decide**: rejected because rules would still be split between the service (authorization, messages, index-name translation) and the repository (state checks), with outcome unions and switches between the two.

## Consequences

- Reads and listings stay in the services and repositories. Only state-changing writes belong in `src/scheduling/`. Don't add a Session or Session Request write anywhere else.
- Verbs return database rows, not DTOs. Mapping (including Meeting Link visibility) stays outside the module.
- The module is tested through its verbs against local Postgres, not with mocked repositories.
