# Every Booking has its own Meeting Link, added by the Owner after booking

Meeting Links used to be reused. Each Availability had one that every Session approved from it copied, and a published Session kept its link through a Reopen. A former Partner who still had the URL could then join the Owner's later Sessions with other people. Now a Meeting Link belongs to one Booking. Publishing a Session and creating an Availability don't take a link. Once a Session is booked, its Owner adds the link, and they can change or remove it until the Session starts. Reopen removes it. A unique index over every Session's link, including Sessions that are cancelled or completed, rejects reuse with `409 Conflict`. This follows the Preply model, where the meeting place is set per lesson.

## Considered Options

- **Keep a link per Availability, copied into each Session**: rejected because every Partner it ever booked knows the link for all the Owner's later Sessions.
- **Stop copying links but don't enforce uniqueness**: rejected because an Owner pasting a personal room into every Session would recreate the same leak. The index can't catch a variation of the same URL, but it stops plain reuse.
- **Let the Owner set the link on an open Session or when publishing**: rejected because a link set before booking could carry over to the next Partner after a Reopen.

## Consequences

- This replaces the "Meeting Link" part of ADR-0007's amendment. `sessionForApprovedProposal` no longer gives the booked Session a link.
- A booked Session can have no link yet. Responses distinguish the cases. A viewer who may see the link and has one gets `meetingLink: "<url>"`. A viewer who may see it before it's added gets `meetingLink: null`. Anyone else gets no `meetingLink` field at all.
- Only the Owner sets the link, through the existing Session update in the Scheduling module (ADR-0004), and only while the Session is booked and hasn't started.
- Once a link has been used it can never be used again, even after its Session is cancelled.
- The migration drops the Availability's link and fails if Sessions already share one. As with ADR-0005, the hosted demo is fixed by a demo reset before deploying.
