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
	/** The house itself, when it is an Active home on the feed there. */
	home: PickHome | null;
	/** Active homes on the feed in that community, the house included. */
	homesHere: number;
	/** The filmed communities nearest the house, nearest first. */
	nearby: (PickTile & { miles: number })[];
	/** The film of the city the house is in. */
	city: PickTile | null;
};

const ANSWER_WITHIN_MS = 10_000;

/** One lookup; null when it could not be asked or answered. */
export async function fetchLookup(
	q: string,
	from: "agent" | "search",
	keep: boolean,
): Promise<LookupResult | null> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	const token = data.session?.access_token;
	const abort = new AbortController();
	const t = setTimeout(() => abort.abort(), ANSWER_WITHIN_MS);
	try {
		const res = await fetch(lookupUrl(q, from, keep), {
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
