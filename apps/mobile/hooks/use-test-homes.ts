/**
 * The filmed homes (phase523.2; for every account since phase562), in any
 * bundle — and, in a development bundle, the six FMLS test listings' films as
 * stand-ins (`TEST_HOMES`, `lib/feed/test-homes.ts`).
 *
 * Read once for the whole app: the feed, a place's page and the Explore
 * page's link all ask, and the answer does not change while the app is open.
 */
import { useEffect, useState } from "react";
import { feedPoolUrl } from "../lib/api/base";
import type { ListingCardV3 } from "../lib/feed/card-types";
import { parsePoolResponse } from "../lib/feed/pool-dto";
import { TEST_HOMES } from "../lib/listings-in-app";

const NONE: readonly ListingCardV3[] = [];
let read: Promise<readonly ListingCardV3[]> | null = null;
/** What `read` resolved to, so a screen opened later has them on its first render. */
let loaded: readonly ListingCardV3[] = NONE;

/**
 * Whether this phone shows homes. Everyone's does, signed in or not, since
 * phase562 — owner, 2026-12-02: 「现在让房源信息对所有人都能看 没几套 现在是
 * 小范围demo」, then 「放开，发 OTA」 after being told the app is not yet a
 * Vendor System under the FMLS agreement and that 1.1.3's review notes say
 * the screen is limited to two accounts. Until then it was two accounts
 * (the owner's and FMLS's review login).
 *
 * Still a hook, and still `boolean | undefined`, so the screens that wait on
 * it need no change if the answer depends on the session again.
 */
export function useHomesOn(): boolean | undefined {
	return true;
}

async function fetchTestHomes(): Promise<readonly ListingCardV3[]> {
	const res = await fetch(
		feedPoolUrl({
			stage: 4,
			offset: 0,
			limit: 12,
			videosOnly: true,
			listings: true,
			places: false,
		}),
	);
	if (!res.ok) throw new Error(`test homes: HTTP ${res.status}`);
	const homes = parsePoolResponse(await res.json()).pool.listings;
	// Outside a development bundle only real homes — ones that belong to a
	// neighbourhood. The sandbox rows are not for sale.
	loaded = TEST_HOMES ? homes : homes.filter((h) => h.communityId);
	return loaded;
}

export function useTestHomes(): readonly ListingCardV3[] {
	const on = useHomesOn();
	const [homes, setHomes] = useState(loaded);
	useEffect(() => {
		if (!on) {
			// Signed out, or another account: drop what an earlier sign-in read.
			loaded = NONE;
			read = null;
			setHomes(NONE);
			return;
		}
		let alive = true;
		read ??= fetchTestHomes().catch(() => {
			// Let the next screen that asks try again.
			read = null;
			return NONE;
		});
		read.then((h) => alive && setHomes(h));
		return () => {
			alive = false;
		};
	}, [on]);
	return homes;
}
