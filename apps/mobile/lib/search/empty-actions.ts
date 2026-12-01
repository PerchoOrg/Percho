/**
 * The two ways out of an empty search (phase507; owner 2026-12-01: shown to
 * everyone, buyer or agent): "Request this community" and "Make a
 * Spotlight". The request goes to `/api/mobile/community-request`; the
 * Spotlight button lands wherever the user's next step is.
 */
import { communityRequestUrl } from "../api/base";
import { installId } from "../install-id";
import { supabase } from "../supabase";
import type { SearchResult } from "./search-dto";

/**
 * When the request buttons show: no city and no community came back, and
 * either nothing at all did or the words named a place we hold without a
 * film (phase508.1 — "roswell" finds two schools and nothing to watch).
 */
export function showRequestActions(r: SearchResult): boolean {
	if (r.cities.length + r.communities.length > 0) return false;
	return (
		r.listings.length + r.schools.length === 0 || r.placeKind !== undefined
	);
}

export type SpotlightPath = "/auth" | "/agent/join" | "/agent/new";

/**
 * Signed out → sign in (the "agent or buyer?" question follows it); signed
 * in without an agent card → the card, which goes on to the first
 * Spotlight; an agent → straight to a new Spotlight.
 */
export function spotlightPath(s: {
	signedIn: boolean;
	agent: boolean;
}): SpotlightPath {
	if (!s.signedIn) return "/auth";
	return s.agent ? "/agent/new" : "/agent/join";
}

/** True once the server has the request (a repeat is accepted too). */
export async function requestCommunity(q: string): Promise<boolean> {
	try {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
		};
		const { data } = await supabase()
			.auth.getSession()
			.catch(() => ({ data: { session: null } }));
		const token = data.session?.access_token;
		if (token) headers.Authorization = `Bearer ${token}`;
		const res = await fetch(communityRequestUrl(), {
			method: "POST",
			headers,
			body: JSON.stringify({ installId: await installId(), q }),
		});
		return res.ok;
	} catch {
		return false;
	}
}
