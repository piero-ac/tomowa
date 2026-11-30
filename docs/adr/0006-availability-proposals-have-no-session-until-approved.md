# A proposal within Availability has no Session until it is approved

An Owner can offer weekly Availability (in their Profile's time zone, for one language pair). Within it, a Requester proposes a start time and length at an Opening. We record the proposal as a Session Request that carries its Availability, start, and duration but has no Session. Approving it creates a booked Session and Declines every other pending proposal that overlaps it. Whenever an Owner gains a Commitment, through publishing or approving, overlapping pending proposals are Declined too. We chose this so that strangers can't block an Owner's hours with requests nobody answers, and because pending requests are deliberately not Commitments (ADR-0005).

## Considered Options

- **Requesting creates an unlisted open Session that holds the time**: this would have reused the existing approve and Decline verbs unchanged. It was rejected because unanswered requests would block the Owner's time and other Requesters.
- **Instant booking (Preply-style)**: rejected for now because peer exchange partners are not paid to keep a full calendar. It could return as a per-Availability setting.
- **A separate term and table for proposals**: rejected because the lifecycle (pending, approved, declined, cancelled; Cancel Request; Cancel Booking) is identical to a Session Request's.

## Consequences

- A Session Request references either a published Session, or an Availability with a proposed time. Approving a proposal links it to the Session it created, and it keeps that link if the Booking is later cancelled. ADR-0003's "the approved Session Request is the Booking" still holds once the Session exists.
- Cancel Booking on a Session that came from Availability cancels the Session instead of Reopening it, so the time is free again.
- Once a Session is booked, its start time and duration can't be changed. This now applies to published Sessions too.
- Openings are calculated when they're requested, from the Availability windows minus the Owner's Commitments, the Owner's notice (12 hours by default), and a fixed 4-week horizon. They are never stored.
- A Requester may hold at most 3 pending proposals per Owner. Editing an Availability doesn't touch existing Bookings or pending proposals.
