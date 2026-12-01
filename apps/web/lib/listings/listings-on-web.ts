/**
 * Whether the public web shows home listings at all.
 *
 * On again since phase504 (owner, 2026-12-01). It was off from phase311
 * (2026-11-14, "web上不要显示房子"), which also hid the FMLS Rule 13
 * disclosures; FMLS then held live access until they could see them on the
 * site. The licence fee is paid. The listings shown are still the six FMLS
 * test rows — no live import yet (owner: "只用测试"). iOS keeps its own switch
 * (`apps/mobile/lib/listings-in-app.ts`) and still shows none.
 *
 * Off means: every buyer-facing listing route redirects to the neighbourhood
 * grid (`isListingRoute`, enforced in the middleware), and the surfaces that
 * embed listings — search, Favorites, the community page and its feed — skip
 * the listing read. The agent dashboard is untouched: agents still manage
 * their own listings there.
 *
 * One page is outside this switch, on the owner's instruction (2026-11-27,
 * 「加房子分享」): `/watch/home/<id>`, what a home shared from the app opens.
 * Nothing links to it and it is not indexed; see its header.
 */
export const LISTINGS_ON_WEB = true;

/**
 * The buyer's home surface — where the landing page, sign-in and empty states
 * send them, and where a listing route redirects while listings are off.
 */
export const BUYER_HOME = LISTINGS_ON_WEB ? '/browse' : '/communities';

/**
 * Buyer-facing routes whose whole purpose is listings: the For You grid and
 * swipe feed (`/browse/*`), the legacy `/nearby`, listing pages (`/v/*`) and
 * agent portfolio pages (`/a/*`, a grid of the agent's listings).
 */
export function isListingRoute(path: string): boolean {
  return (
    path === '/browse' ||
    path.startsWith('/browse/') ||
    path === '/nearby' ||
    path.startsWith('/v/') ||
    path.startsWith('/a/')
  );
}
