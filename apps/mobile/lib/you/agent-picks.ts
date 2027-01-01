/**
 * The Community Picks an agent sent this buyer (phase912) — `GET
 * /api/mobile/picks`, found by the account's email: the lists they followed
 * with it on the page.
 */
import type { CommunityFacts } from "@percho/shared/community-profile";
import type { Lang } from "@percho/shared/lang";
import type { PersonSaid } from "@percho/shared/picks";
import type { SpokenLine } from "@percho/shared/subtitle-lines";
import type { Result } from "../agent/api";
import { apiBase } from "../api/base";
import { readerId } from "../install-id";
import { supabase } from "../supabase";

export type BuyerPick = {
	code: string;
	url: string;
	title: string;
	/** `id` since phase1148; absent from an older server and from a list kept before. */
	agent: {
		id?: string;
		name: string;
		photoUrl: string | null;
		brokerage: string | null;
	};
	communities: number;
	/** Cities picked (phase916); absent from an older server. */
	cities?: number;
	liked: number;
	covers: string[];
	/** Those of `covers` they liked (phase1643); absent from an older server. */
	likedCovers?: string[];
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

// ─── One list, read and answered in the app (phase919) ───────────────────────
// The client page's own routes, `/api/picks/<code>/*`: the code is the right
// to see and answer it. Each call says who is reading (phase1636) — the
// account, and this install's id, which is all there is signed out — so the
// answers go on that person's own list, and the agent who made the list is told
// it is theirs (phase1122).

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
	/** What research found about the community itself, in the page's language (phase1214); absent from an older server. */
	placeFacts?: CommunityFacts | null;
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

/**
 * Who a list is read by (phase1636), as the server finds them: `mine`, their
 * own list is open; `free`, it is theirs who answers first; `new`, they get
 * their own at their first answer; `ask`, they say who they are first, by one
 * of `names` or by typing another.
 */
export type PickWho = {
	is: "mine" | "free" | "new" | "ask";
	/** What the agent knows them by; null until they say it. */
	name: string | null;
	names: { id: string; name: string; taken: "no" | "browser" | "account" }[];
};

export type BuyerPickPage =
	| { closed: true; agentName: string; lang?: Lang }
	| {
			closed: false;
			code: string;
			/** What the agent chose for this client (phase1135); absent from an older server. */
			lang?: Lang;
			who: PickWho;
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
			/** The agent named no budget (phase1645): every home for sale is here; absent from an older server. */
			homesAny?: boolean;
			/** Tables of facts written for this buyer; absent from an older server. */
			blocks?: {
				title: { en: string };
				columns: { en: string }[];
				rows: { label: { en: string }; values: { en: string }[] }[];
				source?: { en: string };
			}[];
			/** The answers as they stand have been sent to the agent. */
			answersSent?: boolean;
			/** They were sent once, so what is unsent now is a change (phase1636). */
			answersSentBefore: boolean;
			/** The agent wrote to them before they had an account, and it is not opened yet (phase1636). */
			messageWaiting: boolean;
			/** What the others on the link said, each under their name (owner, 2026-12-31); absent from an older server. */
			others?: PersonSaid[];
	  };

/** The signed-in agent made this list: what sharing it from its preview needs. */
export type OwnPick = { id: string; draft: boolean };

/**
 * `me` is the browser the link was handed on from, off its address (phase1636):
 * what its person answered there is theirs here too.
 */
export async function getPickPage(
	code: string,
	me?: string,
): Promise<Result<{ page: BuyerPickPage; mine?: OwnPick }>> {
	const [token, browser] = await Promise.all([sessionToken(), readerId()]);
	const by = new URLSearchParams({ browser, ...(me ? { me } : {}) });
	try {
		const res = await fetch(
			`${apiBase()}/api/picks/${encodeURIComponent(code)}?${by}`,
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

/** What the others on the link have said by now, for a page that is open already; null when it did not come. */
export async function getOthers(code: string): Promise<PersonSaid[] | null> {
	const [token, browser] = await Promise.all([sessionToken(), readerId()]);
	const res = await fetch(
		`${apiBase()}/api/picks/${encodeURIComponent(code)}/others?${new URLSearchParams({ browser })}`,
		token ? { headers: { Authorization: `Bearer ${token}` } } : {},
	).catch(() => null);
	if (!res?.ok) return null;
	return ((await res.json()) as { others: PersonSaid[] }).others;
}

/** What a list's own routes are told. */
export type PickAnswer = {
	communityId?: string;
	verdict?: BuyerVerdict | null;
	note?: string | null;
	passReason?: string | null;
	watched?: boolean;
	homeId?: string;
	kind?: "watch" | "map" | "homes";
	placeId?: string;
	pct?: 25 | 50 | 90;
	/** With the shortlist, from somebody the agent has no name for. */
	name?: string;
	me?: string;
};

/** The answer's status; 0 when nothing came back. */
async function post(path: string, body: object): Promise<Response | null> {
	const [token, browser] = await Promise.all([sessionToken(), readerId()]);
	return fetch(`${apiBase()}${path}`, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		},
		body: JSON.stringify({ ...body, browser }),
	}).catch(() => null);
}

/**
 * A heart, a maybe, a pass, a note — what was looked at — how far a tour was
 * watched and the shortlist sent (phase1063.8), as the web page sends them.
 * Answers with the status, 0 when nothing came back: 409 is "say who you are".
 */
export const answerPick = (
	code: string,
	path: "react" | "seen" | "event" | "answer",
	body: PickAnswer,
): Promise<number> =>
	post(`/api/picks/${encodeURIComponent(code)}/${path}`, body).then(
		(r) => r?.status ?? 0,
	);

/** They say who they are at a link: a name on it, or one they type (phase1636). */
export const sayWho = (
	code: string,
	say: { id: string } | { name: string },
): Promise<"ok" | "taken" | "failed"> =>
	post(`/api/picks/${encodeURIComponent(code)}/who`, say).then((r) =>
		r?.ok ? "ok" : r?.status === 409 ? "taken" : "failed",
	);

/**
 * A signed-in buyer opened this list in the app (phase931): it is theirs, in
 * their conversation with the agent (phase1636). Where the link is another's
 * or offers names, they say who they are first and nothing is kept yet.
 * Signed out, nothing is sent. Answers with the status, 0 when nothing came
 * back: 404 is a list that is closed or gone. And with the conversation the
 * list is in (phase1646), which an older server does not say.
 */
export async function claimPick(
	code: string,
	me?: string,
): Promise<{ status: number; threadId: string | null }> {
	if (!(await sessionToken())) return { status: 401, threadId: null };
	const r = await post("/api/mobile/picks/claim", {
		code,
		...(me ? { me } : {}),
	});
	const { threadId } = (r?.ok ? await r.json().catch(() => ({})) : {}) as {
		threadId?: string | null;
	};
	return { status: r?.status ?? 0, threadId: threadId ?? null };
}

/** Opens what the agent wrote before they had an account: the conversation it is in now. */
export async function openWaiting(code: string): Promise<string | null> {
	const r = await post("/api/mobile/picks/claim", { code, open: true });
	if (!r?.ok) return null;
	const { threadId } = (await r.json().catch(() => ({}))) as {
		threadId?: string;
	};
	return threadId ?? null;
}
