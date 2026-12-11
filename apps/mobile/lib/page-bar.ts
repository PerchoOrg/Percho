/**
 * The one top bar every pushed screen wears (phase915; owner picked option C
 * off the page-bar sheet: 「c」) — the numbers it is drawn from, and when its
 * small title shows. Drawn by `components/page-bar/PageBar.tsx`.
 *
 *     (‹)                  Title                  Edit   ← bar, 44 high
 *     ───────────────────────────────────────────────   ← once scrolled
 *     Title                                             ← large, title1
 *
 * The page's name is a large heading under the bar, like the tab roots'.
 * Once the content has scrolled it out from under the bar, the same name
 * fades into the bar's middle and a hairline comes under the bar — Apple's
 * collapse, as Airbnb draws it.
 *
 * Pure on purpose: the threshold is the only decision here, and it is
 * testable without a native module.
 */

/** The bar's row: the iOS navigation bar's height. */
export const PAGE_BAR_ROW = 44;
/** Under the status bar, before the row. */
export const PAGE_BAR_TOP_GAP = 4;
/** The way back / the way out: a round disc this wide. */
export const PAGE_DISC = 32;
/** What a disc gives the finger on each side, so its hit area is 44 × 44. */
export const PAGE_DISC_SLOP = (PAGE_BAR_ROW - PAGE_DISC) / 2;

/**
 * Before the large title has laid out: its 4 of padding and one line of
 * `title1` (32pt serif, ~38 tall). Replaced by the real figure on layout.
 */
export const DEFAULT_COLLAPSE_AT = 42;

/**
 * How far the content scrolls before the small title shows: to the large
 * title's foot, i.e. once it has gone under the bar. `layout` is the large
 * title's frame in the scrolled content.
 */
export function collapseThreshold(layout: {
	y: number;
	height: number;
}): number {
	return Math.max(0, layout.y + layout.height);
}

/** True once the content has scrolled the large title out from under the bar. */
export function isCollapsed(offsetY: number, threshold: number): boolean {
	return threshold > 0 && offsetY >= threshold;
}
