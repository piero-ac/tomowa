# Tomowa

Tomowa arranges one-to-one language-exchange practice between two people: one publishes a time, others ask to join it, and the publisher picks one.

## Language

### Scheduling

**Session**:
One published one-to-one practice time, with a start, a duration, and the languages it practises.
_Avoid_: Slot, practice time, availability, event

**Owner**:
The user who published a Session.
_Avoid_: Host, creator, tutor

**Session Request**:
A user's ask to take part in another user's Session, together with its decision history.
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
A Session that is open or booked: one that has not been cancelled or completed. An Owner can have only one Active Session at a given start time.
_Avoid_: Live session, current session

**Decline**:
An Owner turns down a pending Session Request on their open Session before it starts. Approving one Session Request Declines every other pending request on that Session.
_Avoid_: Reject, deny

**Active Session Request**:
A Session Request that is pending or approved. A Requester can have only one Active Session Request per Session.
_Avoid_: Open request, live request

**Reopen**:
After a Cancel Booking, the Session becomes open again. Requests declined when the Booking was made stay declined; new requests may be submitted.
_Avoid_: Relist, republish, unbook

### Cancellation

Never say "cancel" on its own; always name what is being cancelled.

**Cancel Request**:
A Requester ends their own pending Session Request before the Session starts. The Session is unaffected.
_Avoid_: Withdraw, retract

**Cancel Booking**:
A Partner ends a Booking before it starts, and the Session is Reopened. Only the Partner can do this; an Owner who wants out must Cancel Session.
_Avoid_: Back out, unbook, drop out

**Cancel Session**:
An Owner ends a Session before it starts; every Active Session Request on it is cancelled with it. A Session that never received any Session Request is removed entirely rather than kept as cancelled.
_Avoid_: Delete session, close, unpublish

### Sharing

**Meeting Link**:
The private URL where a Session takes place, visible only to its Owner and its Partner.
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
The seeded set of Profiles, Sessions, and Session Requests that a demo reset restores for the Personas.
_Avoid_: Fixtures, seed data
