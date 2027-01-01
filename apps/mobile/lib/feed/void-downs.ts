/**
 * What a phone, or an account, still holds from when a place could be turned
 * down — all void (phase1586; owner, 2026-12-30: 「以前做过这个功能的，全部作废。
 * 以前做过这个功能产生的任何影响，也作废」).
 *
 * Until phase414 every swipe to the left was a "no": the place went on a list
 * dealt last and never suggested beside another, its city sank, and fifteen in
 * a row on cities took every city's card out of the feed. A thumbs-down did the
 * same from then on, and hid the place. No screen offers either now, so nothing
 * could have undone them.
 *
 * Done once, and marked (`downsVoid`): a city's tally counts cards left almost
 * at once too (`applySkip`), and those counted after this stay.
 */
import { type RecentEntry, seenOnly } from "./recent";
import type { SignalState } from "./signals";

/**
 * Written beside the signals on the phone, empty: a build from before
 * phase1586 reads these without asking whether they are there, and one may
 * still open on this state — a store update starts on the bundle it came with.
 */
export const EMPTY_OLD_LISTS = {
	passedCommunityIds: [],
	dryStreak: {},
	skippedLayers: [],
};

/** A taste as an older build may have written it. */
interface OldTaste {
	signals: SignalState & {
		passedCommunityIds?: unknown;
		dryStreak?: unknown;
		skippedLayers?: unknown;
	};
	recent: readonly (Omit<RecentEntry, "verdict"> & {
		verdict?: "left" | "right";
	})[];
	hiddenIds?: unknown;
	downsVoid?: unknown;
}

export function voidDowns(taste: OldTaste): {
	signals: SignalState;
	recent: RecentEntry[];
	downsVoid: true;
} {
	const {
		passedCommunityIds: _passed,
		dryStreak: _streak,
		skippedLayers: _skipped,
		...signals
	} = taste.signals;
	return {
		signals:
			taste.downsVoid === true
				? signals
				: {
						...signals,
						geo: signals.geo.flatMap((g) =>
							g.right > 0 ? [{ ...g, left: 0 }] : [],
						),
					},
		recent: taste.recent.map(({ verdict, ...e }) =>
			verdict === "right" ? { ...e, verdict } : seenOnly(e),
		),
		downsVoid: true,
	};
}
