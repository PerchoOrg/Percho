/**
 * Homes for one account (phase523.2), in any bundle — and, in a development
 * bundle, the six FMLS test listings' films as stand-ins (`TEST_HOMES`,
 * `lib/feed/test-homes.ts`). For anyone else: none, and no request is made.
 *
 * Read once for the whole app: the feed, a place's page and the Explore
 * page's link all ask, and the answer does not change while the app is open.
 */
import { useEffect, useState } from "react";
import { feedPoolUrl } from "../lib/api/base";
import type { ListingCardV3 } from "../lib/feed/card-types";
import { parsePoolResponse } from "../lib/feed/pool-dto";
import { TEST_HOMES } from "../lib/listings-in-app";
import { useAuthStore } from "../state/auth";

const NONE: readonly ListingCardV3[] = [];
let read: Promise<readonly ListingCardV3[]> | null = null;
/** What `read` resolved to, so a screen opened later has them on its first render. */
let loaded: readonly ListingCardV3[] = NONE;

/**
 * The accounts that see homes, now that live FMLS homes are among them. The
 * app is not yet a Vendor System under the FMLS agreement, so these are a
 * test, not a display:
 *   - the owner (2026-12-02: 「只给我一个人的账号看做测试」, then 「直接推到正式版
 *     里 只对我一个人的账户显示」);
 *   - `fmls-review@percho.co`, the account FMLS was given to review the web
 *     (phase504), so FMLS can review the app before it shows homes to anyone.
 */
const HOME_TESTERS: ReadonlySet<string> = new Set([
	"ebd08ce2-78a1-4150-8243-484bacc0b46c",
	"ec043190-ffd9-40c8-afa2-afba3fd48514",
]);

/**
 * Whether this phone shows homes: true only for a tester's account.
 * `undefined` until the session has been read, so a screen can wait instead
 * of redirecting away on its first render.
 */
export function useHomesOn(): boolean | undefined {
	const hydrated = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id);
	return hydrated ? !!userId && HOME_TESTERS.has(userId) : undefined;
}

async function fetchTestHomes(): Promise<readonly ListingCardV3[]> {
	const res = await fetch(
		feedPoolUrl({
			stage: 4,
			offset: 0,
			limit: 12,
			videosOnly: true,
			listings: true,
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
