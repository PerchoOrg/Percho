/**
 * The Community Picks an agent sent this buyer (phase912) — `GET
 * /api/mobile/picks`, found by the account's email: the lists they followed
 * with it on the page.
 */
import type { Lang } from "@percho/shared/lang";
import { placesWords } from "@percho/shared/picks";
import type { SpokenLine } from "@percho/shared/subtitle-lines";
import type { Result } from "../agent/api";
import { apiBase } from "../api/base";
import { supabase } from "../supabase";

export type BuyerPick = {
	code: string;
	url: string;
	title: string;
	agent: { name: string; photoUrl: string | null; brokerage: string | null };
	communities: number;
	/** Cities picked (phase916); absent from an older server. */
	cities?: number;
	liked: number;
	covers: string[];
	sentAt: string;
};

async function sessionToken(): Promise<string | undefined> {
	const { data } = await supabase()
		.auth.getSession()
		.catch(() => ({ data: { session: null } }));
	return data.session?.access_token;
}

export async function listMyPicks(): Promise<Result<{ picks: BuyerPick[] }>> {
	const token = await sessionToken();
	if (!token) return { ok: false, status: 401, error: "sign_in_required" };
	try {
		const res = await fetch(`${apiBase()}/api/mobile/picks`, {
			headers: { Authorization: `Bearer ${token}` },
		});
		if (!res.ok)
			return { ok: false, status: res.status, error: String(res.status) };
		return { ok: true, data: (await res.json()) as { picks: BuyerPick[] } };
	} catch {
		return { ok: false, status: 0, error: "network" };
	}
}

/** "From Qiao · 3 communities · you liked 1". */
export function buyerPickLine(
	p: Pick<BuyerPick, "agent" | "communities" | "cities" | "liked">,
): string {
	const first = p.agent.name.split(/\s+/)[0] ?? p.agent.name;
	const parts = [`From ${first}`, placesWords(p.communities, p.cities ?? 0)];
	if (p.liked > 0) parts.push(`you liked ${p.liked}`);
	return parts.join(" · ");
}

// ─── One list, read and answered in the app (phase919) ───────────────────────
// The client page's own routes, `/api/picks/<code>/*`: the code is the right
// to see and answer it. The session goes along with the read alone, so the
// agent who made the list is told it is theirs (phase1122).

export type BuyerPickHome = {
	id: string;
	price: number | null;
	beds: number | null;
	baths: number | null;
	sqft: number | null;
	address: string | null;
	photo: string | null;
	mls: string | null;
	office: string | null;
	updatedAt: string | null;
	isNew: boolean;
	/** On a buyer's own page (phase1063): the year built, and new or redone by the listing's word. */
	built?: number | null;
	fresh?: "new" | "redone" | null;
	/** What the brief prefers, as this home has it: "One level", "No HOA". */
	tags?: string[];
};

export type BuyerVerdict = "like" | "maybe" | "pass";

export type BuyerPickPlace = {
	kind?: "community" | "city";
	id: string;
	slug: string;
	name: string;
	place: string;
	cover: string;
	price: string | null;
	facts: string[];
	homesAll: number;
	reason: string | null;
	film: { url: string; poster: string } | null;
	/** Its film's subtitles in the page's language, a list a sentence (phase1135); absent from an older server. */
	subtitles?: SpokenLine[][];
	homesInBudget: BuyerPickHome[];
	/** A maybe and a pass's reason are a buyer's own page's (phase1063). */
	reaction: {
		verdict: BuyerVerdict | null;
		note: string | null;
		passReason?: string | null;
	};
	/** Why it is on a buyer's own page: "Built 2019–2022", "4 homes that fit sold here in the past year". */
	basis?: string[];
	/** Where a community is, for the map of the picks; null for a city. */
	at?: { lat: number; lng: number } | null;
};

export type BuyerPickPage =
	| { closed: true; agentName: string; lang?: Lang }
	| {
			closed: false;
			code: string;
			/** What the agent chose for this client (phase1135); absent from an older server. */
			lang?: Lang;
			clientName: string;
			title: string;
			note: string | null;
			criteria: string[];
			agent: {
				/** With `messages`, whether they can be written to in the app (phase1137); both absent from an older server. */
				id?: string;
				messages?: boolean;
				name: string;
				brokerage: string | null;
				phone: string | null;
				email: string | null;
				photoUrl: string | null;
			};
			places: BuyerPickPlace[];
			/** "brief" on a page made for one buyer (phase1063); absent from an older server. */
			homesAre?: "budget" | "brief";
			/** The homes answer more than a price (phase1127); absent from an older server. */
			homesFit?: boolean;
			/** Tables of facts written for this buyer; absent from an older server. */
			blocks?: {
				title: { en: string };
				columns: { en: string }[];
				rows: { label: { en: string }; values: { en: string }[] }[];
				source?: { en: string };
			}[];
			/** The answers as they stand have been sent to the agent. */
			answersSent?: boolean;
	  };

/** The signed-in agent made this list: what sharing it from its preview needs. */
export type OwnPick = { id: string; draft: boolean };

export async function getPickPage(
	code: string,
): Promise<Result<{ page: BuyerPickPage; mine?: OwnPick }>> {
	const token = await sessionToken();
	try {
		const res = await fetch(
			`${apiBase()}/api/picks/${encodeURIComponent(code)}`,
			token ? { headers: { Authorization: `Bearer ${token}` } } : {},
		);
		if (!res.ok)
			return { ok: false, status: res.status, error: String(res.status) };
		return {
			ok: true,
			data: (await res.json()) as { page: BuyerPickPage; mine?: OwnPick },
		};
	} catch {
		return { ok: false, status: 0, error: "network" };
	}
}

/**
 * A heart, a maybe, a pass, a note — what was looked at — and, on a buyer's
 * own page, how far a tour was watched and the shortlist sent (phase1063.8),
 * as the web page sends them.
 */
export function answerPick(
	code: string,
	path: "react" | "seen" | "event" | "answer",
	body: {
		communityId?: string;
		verdict?: BuyerVerdict | null;
		note?: string | null;
		passReason?: string | null;
		watched?: boolean;
		homeId?: string;
		kind?: "watch" | "map" | "homes";
		placeId?: string;
		pct?: 25 | 50 | 90;
	},
): Promise<boolean> {
	return fetch(`${apiBase()}/api/picks/${encodeURIComponent(code)}/${path}`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	})
		.then((r) => r.ok)
		.catch(() => false);
}

/**
 * A signed-in buyer opened this list in the app (phase931): the server keeps it
 * under their FROM YOUR AGENT. Signed out, nothing is sent.
 */
export async function claimPick(code: string): Promise<boolean> {
	const token = await sessionToken();
	if (!token) return false;
	return fetch(`${apiBase()}/api/mobile/picks/claim`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ code }),
	})
		.then((r) => r.ok)
		.catch(() => false);
}
