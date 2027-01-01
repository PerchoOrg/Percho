/**
 * The two ways out of an empty search (phase507; owner 2026-12-01: shown to
 * everyone, buyer or agent): "Request this community" and "Take photos or
 * videos of …". The request goes to `/api/mobile/community-request`; the
 * photos button lands wherever the user's next step is.
 */
import { communityRequestUrl } from "../api/base";
import { installId } from "../install-id";
import { supabase } from "../supabase";
import type { SearchResult } from "./search-dto";

/**
 * When the request buttons show: no city, metro area or community came back, and
 * either nothing at all did or the words named a place we hold without a
 * film (phase508.1 — "roswell" finds two schools and nothing to watch).
 */
export function showRequestActions(r: SearchResult): boolean {
	if (r.cities.length + r.areas.length + r.communities.length > 0) return false;
	return (
		r.listings.length + r.schools.length === 0 || r.placeKind !== undefined
	);
}

/**
 * Where "Take photos or videos of …" goes (phase516; owner 2026-12-01: a
 * user's material is for Percho's own video, an agent's becomes their
 * Spotlight). Signed out → sign in first (the "agent or buyer?" question
 * follows); an agent → a new Spotlight; anyone else → `/contribute`, with
 * the community when the search settled on one.
 */
export function takePhotosRoute(s: {
	signedIn: boolean;
	agent: boolean;
	q: string;
	communityId?: string;
	name?: string;
}):
	| "/auth"
	| "/agent/new"
	| {
			pathname: "/contribute";
			params: { q: string; communityId?: string; name?: string };
	  } {
	if (!s.signedIn) return "/auth";
	if (s.agent) return "/agent/new";
	return {
		pathname: "/contribute",
		params: {
			q: s.q,
			...(s.communityId && s.name
				? { communityId: s.communityId, name: s.name }
				: {}),
		},
	};
}

/**
 * What the requester said about the place (phase625): the candidate they
 * picked, or the point they put the pin on when it was none of them.
 */
export type RequestWhere =
	| { communityId: string }
	| { pin: { lat: number; lng: number } };

/** True once the server has the request (a repeat is accepted too). */
export async function requestCommunity(
	q: string,
	where?: RequestWhere,
): Promise<boolean> {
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
			body: JSON.stringify({ installId: await installId(), q, ...where }),
		});
		return res.ok;
	} catch {
		return false;
	}
}
