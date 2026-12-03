# Tomowa

Tomowa arranges one-to-one language-exchange practice between two people. Either one publishes a time, others ask to join it, and the publisher picks one; or one offers weekly Availability, others propose a time within it, and the offerer approves.

## Language

### Scheduling

**Session**:
One published one-to-one practice time, with a start, a duration, and the languages it practises. Its start and duration fall on quarter hours.
_Avoid_: Slot, practice time, availability, event

**Owner**:
The user who published a Session or an Availability.
_Avoid_: Host, creator, tutor, practice partner

**Session Request**:
A user's ask for a Session with another user, together with its decision history: either to join a published Session, or to have one at a proposed time and length within their Availability. A proposal has no Session until it is approved. A Session Request within an Availability is called a "proposal" in code and in the API (ADR-0006); that is a name for this shape, not a separate term.
_Avoid_: Application, join request, RSVP

**Requester**:
A user who has submitted a Session Request.
_Avoid_: Attendee, guest, student

**Partner**:
The one Requester whose Session Request was approved for a Session.
_Avoid_: Attendee, approved requester, match

**Booking**:
A booked Session together with its approved Session Request; the pairing of an Owner and a Partner at a time.
_Avoid_: Reservation, match, appointment

**Active Session**:
A Session that is open or booked: one that has not been cancelled or completed.
_Avoid_: Live session, current session

**Commitment**:
A time a person is held to: an Active Session they own, or a Booking in which they are the Partner. A person's Commitments never overlap; touching end-to-start is not an overlap. Pending Session Requests are not Commitments.
_Avoid_: Busy time, engagement, conflict

**Availability**:
The recurring weekly hours, in the Owner's own time zone and for one Target Language and Help Language, in which Requesters may propose a Session at a time and length of their choosing. An Owner has at most one; they edit it or delete it rather than adding another (ADR-0008). Time already taken by the Owner's Commitments is not free within it.
_Avoid_: Slot, open hours, schedule, calendar

**Opening**:
A start time and allowed length within an Availability that is free of the Owner's Commitments and far enough ahead to meet their notice. Requesters propose Sessions at Openings.
_Avoid_: Slot, free time

**Decline**:
An Owner turns down a pending Session Request before its time starts. Approving one Session Request Declines every other pending request on that Session, and every pending proposal in the Owner's Availability that overlaps it.
_Avoid_: Reject, deny

**Active Session Request**:
A Session Request that is pending or approved. A Requester can have only one Active Session Request per Session.
_Avoid_: Open request, live request

**Reopen**:
After a Cancel Booking on a published Session, the Session becomes open again and loses its Meeting Link. Requests declined when the Booking was made stay declined; new requests may be submitted.
_Avoid_: Relist, republish, unbook

### Cancellation

Never say "cancel" on its own; always name what is being cancelled.

**Cancel Request**:
A Requester ends their own pending Session Request before the Session starts. The Session is unaffected.
_Avoid_: Withdraw, retract

**Cancel Booking**:
A Partner ends a Booking before it starts. A published Session is Reopened; a Session that came from Availability is cancelled and its time is free again. Only the Partner can do this; an Owner who wants out must Cancel Session.
_Avoid_: Back out, unbook, drop out

**Cancel Session**:
An Owner ends a Session before it starts; every Active Session Request on it is cancelled with it. A Session that never received any Session Request is removed entirely rather than kept as cancelled.
_Avoid_: Delete session, close, unpublish

### Sharing

**Meeting Link**:
The private URL where a Booking takes place, which the Owner adds after the Booking is made. It is visible only to the Owner and the Partner. Every Booking has its own; a Meeting Link is never shared between Bookings, so a former Partner can't join someone else's Session. An Availability has no Meeting Link.
_Avoid_: Call link, join URL, video link

### Languages

**Target Language**:
The language a Session practises.
_Avoid_: Session language, learning language

**Help Language**:
The shared language a Session falls back on when the Target Language isn't enough.
_Avoid_: Support language, native language

**Learning Language**:
The language a person is working to improve, as stated on their Profile.
_Avoid_: Target language

**Native Language**:
The language a person can help others with, as stated on their Profile.
_Avoid_: Help language, first language

### People

**Profile**:
A user's public, application-facing identity in Tomowa.
_Avoid_: Account, user record

### Demo

**Persona**:
One of three shared demo accounts (`owner`, `requester`, `other`), named for the starting state it demonstrates. It has no special permissions.
_Avoid_: Role, demo role

**Demo Baseline**:
The seeded set of Profiles, Sessions, Session Requests, and Availabilities that a demo reset restores for the Personas.
_Avoid_: Fixtures, seed data
