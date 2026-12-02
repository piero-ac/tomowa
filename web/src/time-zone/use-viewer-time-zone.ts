import { useMyProfile } from "@/api/queries/me";

import { browserTimeZone } from "./time-zone";

/**
 * The time zone the viewer sees times in: their Profile's, or the browser's
 * while the Profile has none (`fromProfile: false`, show a nudge to set it).
 * Uses the browser's zone while the Profile is loading.
 */
export function useViewerTimeZone(): {
	timeZone: string;
	fromProfile: boolean;
	isLoading: boolean;
} {
	const profile = useMyProfile();
	const fromProfile = profile.data?.timezone;

	return {
		timeZone: fromProfile ?? browserTimeZone(),
		fromProfile: Boolean(fromProfile),
		isLoading: profile.isPending,
	};
}
