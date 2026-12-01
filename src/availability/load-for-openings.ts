import { and, eq, isNull } from "drizzle-orm";

import { db } from "../db/index.js";
import { availabilities, availabilityWindows, profiles } from "../db/schema.js";
import { DAY_MS } from "../lib/time.js";
import {
	OPENINGS_HORIZON_DAYS,
	type OpeningsInput,
} from "../openings/index.js";
import { getCommitmentsBetween } from "../repositories/commitments.repository.js";
import type { AvailabilityTx } from "./transaction.js";

export interface AvailabilityForOpenings {
	ownerId: string;
	/** What the pure Openings calculation takes (`openings`, `isOpening`). */
	openingsInput: OpeningsInput;
}

/**
 * Loads a live Availability into the Openings calculation (ADR-0006,
 * ADR-0007): its windows, its Owner's time zone and notice, and the Owner's
 * Commitments from `now` to past the Openings horizon. Browsing Openings and
 * `propose` both use it, so they can't disagree about what is an Opening.
 *
 * Returns `null` when the Availability is missing or deleted; the caller
 * picks the error.
 *
 * Given a caller's transaction `tx`, it runs inside it and takes a shared
 * lock on the Availability, so its windows can't change before the caller
 * commits. That is step 2 of the lock order: the caller must already hold
 * any Profile locks and no Session or Session Request locks.
 */
export async function loadForOpenings(
	availabilityId: string,
	options: { now: Date; tx?: AvailabilityTx },
): Promise<AvailabilityForOpenings | null> {
	const executor = options.tx ?? db;

	const query = executor
		.select()
		.from(availabilities)
		.where(
			and(
				eq(availabilities.id, availabilityId),
				isNull(availabilities.deletedAt),
			),
		);

	const [availability] = options.tx ? await query.for("share") : await query;

	if (!availability) {
		return null;
	}

	const now = options.now;

	const [[owner], windows, commitments] = await Promise.all([
		executor
			.select({ timezone: profiles.timezone })
			.from(profiles)
			.where(eq(profiles.id, availability.ownerId)),
		executor
			.select()
			.from(availabilityWindows)
			.where(eq(availabilityWindows.availabilityId, availability.id)),
		getCommitmentsBetween(
			availability.ownerId,
			{
				startsAt: now,
				// Past the horizon by a day, so the longest duration is covered.
				endsAt: new Date(now.getTime() + (OPENINGS_HORIZON_DAYS + 1) * DAY_MS),
			},
			executor,
		),
	]);

	return {
		ownerId: availability.ownerId,
		openingsInput: {
			windows,
			timezone: owner?.timezone ?? null,
			allowedDurations: availability.allowedDurations,
			minimumNoticeHours: availability.minimumNoticeHours,
			commitments,
			now,
		},
	};
}
