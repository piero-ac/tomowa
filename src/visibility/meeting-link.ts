/**
 * Who sees a Session's Meeting Link (ADR-0009). This is the one place that
 * decides it: the Session's Owner and its current Partner see it, on every
 * endpoint, and nobody else does. The Partner comes from the shared Partner
 * relation (`partnerIdOfSession()` in lib/partner-relation.ts).
 */
export interface MeetingLinkSource {
	ownerId: string;
	meetingLink: string | null;
	/** Who holds the Session's approved request; null when nobody does. */
	partnerId: string | null;
}

/**
 * The `meetingLink` field of a Session as `viewerId` sees it: the URL, `null`
 * when they may see it but the Owner hasn't added one, or no field at all.
 */
export function meetingLinkFor(
	viewerId: string,
	session: MeetingLinkSource,
): { meetingLink?: string | null } {
	const maySee = viewerId === session.ownerId || viewerId === session.partnerId;

	return maySee ? { meetingLink: session.meetingLink } : {};
}
