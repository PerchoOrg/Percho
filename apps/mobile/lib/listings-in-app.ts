/**
 * Whether the main feed deals homes, and whether the pool / search / map
 * requests ask the server for listings.
 *
 * NOT "whether this build shows homes at all" — that is what it meant when it
 * was written, and what the rest of this note describes. Since phase562
 * (owner, 2026-12-02) a filmed community's homes are open to everyone through
 * the community page, Saved and Compare: those screens read `useHomesOn()`
 * (`hooks/use-test-homes.ts`), which is always true, and OR it with this flag.
 * Owner 2026-12-13: 「主feed里暂时不放房源」 — so this stays false, and the
 * feed's home-dealing code behind it stays in place for the day it turns on.
 *
 * The original note, for what `false` still switches off:
 *
 * Off for v1.0 (owner, 2026-10-24 — DEVLOG phase308): the first App Store
 * release is communities only, and FMLS listings arrive in a later version
 * that goes through App Review with them switched on. A build constant, not a
 * server switch, for two reasons:
 *
 * - App Review Guideline 2.3.1: no hidden or dormant features. A v1.0 binary
 *   that a server flag could later turn into a home-search app is exactly that.
 * - The FMLS agreement's Appendix A names only https://www.percho.co/ as the
 *   Vendor System. The app may not show FMLS data until a signed amendment
 *   adds it.
 *
 * Off means the feed's own requests ask the server for no listings
 * (`listings=0`, see `lib/api/base.ts`) — the trade-off doors were built from
 * listing photos — and the You tab's recent strip leaves out a listing swiped
 * in an earlier build.
 */
export const LISTINGS_IN_APP = false;

/**
 * Test homes (phase404.4), for a development bundle only.
 *
 * Owner, 2026-11-26: 「如果需要房子视频 你找之前的素材测试 不要在正式ios里显示就行
 * 只测试」. The step from a neighbourhood to its homes cannot be tried without
 * homes, and there are none to show until the FMLS feed is live — so a dev
 * bundle started with `EXPO_PUBLIC_TEST_HOMES=1` lets the six FMLS test
 * listings' films stand in for whichever neighbourhood is liked
 * (`lib/feed/test-homes.ts`).
 *
 * `__DEV__` is false in every release bundle — a TestFlight or App Store
 * build cannot turn this on whatever its environment says — so the reasons
 * `LISTINGS_IN_APP` is a constant hold here too. It opens the listing page and
 * nothing else: Search, Saved and You stay as the store build has them.
 */
export const TEST_HOMES =
	typeof __DEV__ !== "undefined" &&
	__DEV__ &&
	process.env.EXPO_PUBLIC_TEST_HOMES === "1";

/**
 * Homes ranked by the server (phase461): the feed asks
 * `POST /api/mobile/feed/ranked` for its homes — the best of the whole
 * catalogue for this buyer — instead of paging the pool's fixed order.
 *
 * On wherever homes are on: the build that turns `LISTINGS_IN_APP` on for
 * FMLS gets it with no other change. Before then, a development bundle started
 * with `EXPO_PUBLIC_RANKED_HOMES=synthetic` turns it on against the server's
 * made-up homes, to try the whole path with homes on a phone. `__DEV__` keeps
 * that out of every release bundle, as `TEST_HOMES` is kept out.
 */
export const RANKED_HOMES_FIXTURE =
	typeof __DEV__ !== "undefined" &&
	__DEV__ &&
	process.env.EXPO_PUBLIC_RANKED_HOMES === "synthetic";

export const RANKED_HOMES = LISTINGS_IN_APP || RANKED_HOMES_FIXTURE;
