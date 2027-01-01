/**
 * The address lookup (phase977): which community a home is in, from
 * `/api/mobile/lookup`. Shapes mirror `apps/web/lib/lookup/server.ts`.
 */
import type { PickHome, PickTile } from "../agent/api";
import { lookupUrl } from "../api/base";
import { supabase } from "../supabase";

export type LookupResult = {
	q: string;
	/** The address was read out of a portal link. */
	fromLink: boolean;
	/** Null when the words were not an address or no house was found there. */
	address: { line: string; place: string; lat: number; lng: number } | null;
	/** The community the house is in; null when it is in none we know. */
	community: {
		id: string;
		slug: string;
		name: string;
		city: string;
		state: string;
		filmed: boolean;
	} | null;
	/** Its card, when it has a film. */
	card: PickTile | null;
	/** The house itself, when it is an Active home in `listings` there (it opens in the app). */
	home: PickHome | null;
	/** The house from the FMLS feed, live, wherever it is (phase981); absent from an older server. */
	forSale?: FeedHome | null;
	/** Active homes on the feed in that community, the house included. */
	homesHere: number;
	/** The filmed communities nearest the house, nearest first. */
	nearby: (PickTile & { miles: number })[];
	/** The film of the city the house is in. */
	city: PickTile | null;
};

/** A house for sale, as the FMLS feed has it (phase981). */
export type FeedHome = {
	key: string;
	/** The FMLS number. */
	mls: string | null;
	/** "Active" or "Active Under Contract". */
	status: string;
	address: string;
	/** "Alpharetta, GA 30022" */
	place: string;
	price: number | null;
	beds: number | null;
	baths: number | null;
	sqft: number | null;
	/** The listing brokerage, shown beside the home as the IDX rules ask. */
	office: string | null;
	photos: string[];
};

const ANSWER_WITHIN_MS = 10_000;

/** One lookup; null when it could not be asked or answered. */
export async function fetchLookup(
	q: string,
	from: "agent" | "search",
	keep: boolean,
	/** `useHomesOn()`: whether the house itself may be shown. */
	homes: boolean,
): Promise<LookupResult | null> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	const abort = new AbortController();
	const t = setTimeout(() => abort.abort(), ANSWER_WITHIN_MS);
	try {
		const res = await fetch(lookupUrl(q, from, keep, homes), {
			signal: abort.signal,
			...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
		});
		if (!res.ok) return null;
		return (await res.json()) as LookupResult;
	} catch {
		return null;
	} finally {
		clearTimeout(t);
	}
}
