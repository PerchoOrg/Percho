/**
 * What a Community Picks list says about itself on the agent's screens
 * (phase888) — the lines under a client's name. Pure.
 */
import { usdShort } from "@percho/shared/money";
import { greetingName, placesWords } from "@percho/shared/picks";
import type { PickListItem } from "./api";

/** "just now", "12 min ago", "2 h ago", "3 days ago". */
export function ago(iso: string, now = Date.now()): string {
	const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
	if (min < 2) return "just now";
	if (min < 60) return `${min} min ago`;
	const h = Math.round(min / 60);
	if (h < 24) return `${h} h ago`;
	const d = Math.round(h / 24);
	return d === 1 ? "yesterday" : `${d} days ago`;
}

/** "5 communities · opened 2 h ago", or "… · not opened yet"; "2 cities", "4 places" (phase916). */
export function pickLine(p: PickListItem, now = Date.now()): string {
	const places = placesWords(p.communities, p.cities ?? 0);
	if (p.closed) return `${places} · closed`;
	return `${places} · ${p.openedAt ? `opened ${ago(p.openedAt, now)}` : "not opened yet"}`;
}

/** "♥ 2 · 1 note" — what the client answered; empty when nothing. */
export function answeredLine(p: Pick<PickListItem, "liked" | "notes">): string {
	return [
		p.liked > 0 ? `♥ ${p.liked}` : null,
		p.notes > 0 ? `${p.notes} ${p.notes === 1 ? "note" : "notes"}` : null,
	]
		.filter(Boolean)
		.join(" · ");
}

/** "$539,000" */
export const dollars = (n: number | null) =>
	n === null ? "Price on request" : `$${n.toLocaleString("en-US")}`;

/** "4 bd · 4 ba · 2,235 sq ft" */
export function homeSpecs(
	h: {
		beds: number | null;
		baths: number | null;
		sqft: number | null;
	},
	/** The year it was built, on a buyer's own page (phase1063.8). */
	built?: number | null,
): string {
	return [
		h.beds ? `${h.beds} bd` : null,
		h.baths ? `${h.baths} ba` : null,
		h.sqft ? `${h.sqft.toLocaleString("en-US")} sq ft` : null,
		built ? `built ${built}` : null,
	]
		.filter(Boolean)
		.join(" · ");
}

/**
 * An email to the client, written in the phone's mail app (phase908): the
 * letter's title as the subject, its note, the list's link. The agent fills
 * in the address.
 */
export function emailUrl(title: string, note: string, url: string): string {
	const body = note.trim() ? `${note.trim()}\n\n${url}` : url;
	return `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

/** What the agent sends with new homes: the message, then the list's link. */
export function sendText(message: string, url: string): string {
	const said = message.trim();
	return said ? `${said}\n\n${url}` : url;
}

/** What goes by the share sheet for one community sent as a link (phase1673), as a home's does (`homesText`). */
export function communityText(who: string, name: string, url: string): string {
	return `${who}, a community I’d like you to see: ${name}\n${url}`;
}

/** "Hillbrooke", "Hillbrooke and Windward", "3 communities"; null for none. */
function whereWords(places: readonly string[]): string | null {
	const named = places.filter(Boolean);
	if (named.length === 0) return null;
	if (named.length === 1) return named[0] ?? null;
	if (named.length === 2) return `${named[0]} and ${named[1]}`;
	return `${named.length} communities`;
}

/** "New home for Tia", "3 new homes for Tia": the page that sends them (phase1672). */
export function newHomesTitle(clientName: string, homes: number): string {
	if (homes === 1) return `New home for ${clientName}`;
	return `${homes > 1 ? `${homes} new` : "New"} homes for ${clientName}`;
}

/** Said over the buttons while some are not ticked: they are passed over. */
export const leftOutLine = (out: number) =>
	`The ${out === 1 ? "one" : out} you leave out won’t come up here again.`;

/**
 * The message new homes go with, drafted in the agent's voice (phase947,
 * phase1047). In the app the homes stand under it as cards, so it says where
 * they are and asks (phase1672): "Hi Marcus, here's a new one in Reunion. Want
 * to go see it?" With a link it says what they are and where on the list to
 * look: "Hi Marcus, there's a new home in Reunion: 4 bd, 3 ba, $523,990.\nIt's
 * marked NEW on your list below. Want to go see it?" Neither says "just
 * listed": a home new to the list may have been for sale for weeks.
 */
export function newHomesMessage(
	clientName: string,
	homes: readonly {
		price: number | null;
		beds: number | null;
		baths: number | null;
	}[],
	places: readonly string[],
	byLink: boolean,
): string {
	if (homes.length === 0) return "";
	const hi = `Hi ${greetingName(clientName)},`;
	const one = homes.length === 1 ? homes[0] : undefined;
	const where = whereWords(places) ?? "your communities";
	const ask = one ? "Want to go see it?" : "Which ones would you like to see?";
	if (!byLink) {
		const what = one ? "here's a new one" : `here are ${homes.length} new ones`;
		return `${hi} ${what} in ${where}. ${ask}`;
	}
	const prices = homes
		.map((h) => h.price)
		.filter((n): n is number => n !== null)
		.sort((a, b) => a - b);
	const low = prices[0];
	const high = prices[prices.length - 1];
	const detail = one
		? [
				one.beds ? `${one.beds} bd` : null,
				one.baths ? `${one.baths} ba` : null,
				one.price !== null ? dollars(one.price) : null,
			]
				.filter(Boolean)
				.join(", ")
		: low === undefined || high === undefined
			? ""
			: low === high
				? usdShort(low)
				: `${usdShort(low)} to ${usdShort(high)}`;
	const what = one
		? "there's a new home"
		: `there are ${homes.length} new homes`;
	const lead = `${hi} ${what} in ${where}${
		detail ? `${one ? ":" : ","} ${detail}` : ""
	}.`;
	return `${lead}\n${one ? "It's" : "They're"} marked NEW on your list below. ${ask}`;
}

/**
 * What a list's homes are: those that fit more than a budget — a buyer's own
 * page (phase1063.8), or bedrooms or a size asked for (phase1127); those in a
 * budget; or every one for sale, where the agent named none (phase1645).
 */
export type HomesSaid = "fit" | "budget" | "any";

/**
 * The homes button on a buyer's card (phase951; owner: 「下面一个button写清楚几个
 * 房子on sale 包括几个新的」): "3 for sale in your budget · 2 new".
 */
export function homesButtonLabel(
	homes: number,
	fresh: number,
	said: HomesSaid = "budget",
): string {
	if (said === "fit") {
		return fresh > 0
			? `${homes} for sale that fit · ${fresh} new`
			: `${homes} ${homes === 1 ? "home" : "homes"} for sale that ${homes === 1 ? "fits" : "fit"}`;
	}
	if (said === "any") {
		return fresh > 0
			? `${homes} for sale · ${fresh} new`
			: `${homes} ${homes === 1 ? "home" : "homes"} for sale`;
	}
	const sale = `${homes} ${homes === 1 ? "home" : "homes"} for sale in your budget`;
	return fresh > 0 ? `${homes} for sale in your budget · ${fresh} new` : sale;
}

/** "A+ schools" → A+ over "schools"; "6 min to I-85" → 6 min over "to I-85" (as the web card). */
export function figureParts(fact: string): { value: string; label: string } {
	const m = /^(\S+(?: min)?)\s+(.*)$/.exec(fact);
	return { value: m?.[1] ?? fact, label: m?.[2] ?? "" };
}

export function initials(name: string): string {
	return name
		.split(/\s+/)
		.filter((w) => /^\p{L}/u.test(w))
		.slice(0, 2)
		.map((w) => w.charAt(0).toUpperCase())
		.join("");
}

/**
 * New homes waiting first, then the latest; drafts after them, closed lists
 * last. One client's open lists stay together, where the first of them stands
 * (phase1124; owner 「列表也做」 off `/demos/picks-preview-v1`: Vivian saw a
 * buyer's first list and took it for the only one; the second was three rows
 * further down, folded).
 */
export function picksInOrder(picks: readonly PickListItem[]): PickListItem[] {
	const rank = (p: PickListItem) =>
		p.closed ? 3 : p.draft ? 2 : p.newHomes > 0 ? 0 : 1;
	const sorted = [...picks].sort(
		(a, b) =>
			rank(a) - rank(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
	);
	const client = (p: PickListItem) =>
		`${p.closed} ${p.clientName.trim().toLowerCase()}`;
	const byClient = new Map<string, PickListItem[]>();
	for (const p of sorted) {
		const own = byClient.get(client(p));
		if (own) own.push(p);
		else byClient.set(client(p), [p]);
	}
	return [...byClient.values()].flat();
}

export type PickStatusTone = "active" | "draft" | "closed";

/**
 * The label at a list's top right: the agent's own three states (phase921;
 * owner: 「open 不open是对clients说的 agent自己管理就三种状态 active closed
 * draft」). What the client did — opened, hearts, new homes — is the line
 * under it (`pickSummary`), not a state.
 */
export function pickStatus(p: PickListItem): {
	label: string;
	tone: PickStatusTone;
} {
	if (p.closed) return { label: "Closed", tone: "closed" };
	if (p.draft) return { label: "Draft", tone: "draft" };
	return { label: "Active", tone: "active" };
}

/** The line under the client's name: when it was opened, else when it was sent; notes. */
export function pickWhen(p: PickListItem, now = Date.now()): string {
	const when = p.draft
		? `Made ${ago(p.createdAt, now)} · not sent yet`
		: p.openedAt
			? `Opened ${ago(p.openedAt, now)}`
			: `Sent ${ago(p.createdAt, now)}`;
	return p.notes > 0
		? `${when} · ${p.notes} ${p.notes === 1 ? "note" : "notes"}`
		: when;
}

/**
 * The line at the foot of a client's card (phase900): what they did, in
 * figures — "♥ 2 · ✕ 1 · 1 note · watched 4 of 5" — or when it went, before
 * they opened it.
 */
export function pickSummary(p: PickListItem, now = Date.now()): string {
	if (p.closed) return `Closed · sent ${ago(p.createdAt, now)}`;
	if (p.draft) return `Made ${ago(p.createdAt, now)} · not sent yet`;
	// New homes to send lead the line: they ask for the agent (phase921).
	const fresh =
		p.newHomes > 0
			? `${p.newHomes} new ${p.newHomes === 1 ? "home" : "homes"}`
			: null;
	const line = clientLine(p, now);
	return fresh ? `${fresh} · ${line}` : line;
}

function clientLine(p: PickListItem, now: number): string {
	if (!p.openedAt) return `Sent ${ago(p.createdAt, now)} · not opened yet`;
	const answered = [
		p.liked > 0 ? `♥ ${p.liked}` : null,
		(p.maybe ?? 0) > 0 ? `${p.maybe} maybe` : null,
		p.passed > 0 ? `✕ ${p.passed}` : null,
		p.notes > 0 ? `${p.notes} ${p.notes === 1 ? "note" : "notes"}` : null,
	].filter(Boolean);
	const watched = `watched ${p.watched} of ${p.communities + (p.cities ?? 0)}`;
	return answered.length > 0
		? [...answered, watched].join(" · ")
		: `Opened ${ago(p.openedAt, now)} · ${watched}`;
}

/** The one place a list holds, by name; null for a list of several. */
export const onlyPlace = (p: PickListItem) =>
	p.marks?.length === 1 ? (p.marks[0]?.name ?? null) : null;

/**
 * The first line under a client's name: a list of one place by that place
 * (phase1124), else the picks' name, else the list's title.
 */
export const pickName = (p: PickListItem) =>
	onlyPlace(p) || p.savedName || p.title;

/**
 * A place's three figures on one line (phase902; owner: 「三个数字放一行 不然太乱」):
 * "$523K–$810K · A+ schools · 6 min to I-85".
 */
export const figuresLine = (price: string | null, facts: readonly string[]) =>
	[price, ...facts.map(factWords)].filter(Boolean).join(" · ");

/** A card's figure as a phrase: "1996 year built" → "Built 1996", "$40/mo HOA fee" → "$40/mo HOA". */
const factWords = (fact: string) =>
	fact.replace(/^(\d{4}) year built$/, "Built $1").replace(/ HOA fee$/, " HOA");

/**
 * A community's tags on step 3, a tap from the agent's note: the price first,
 * then the schools, then the rest (phase1121; owner: 「name 页面 每个community
 * 显示价格tag」). Every one of them: they were cut to three with the price
 * last, and the HOA fee pushed it off.
 */
export function pickTags(p: {
	price: string | null;
	facts: readonly string[];
}): string[] {
	const facts = p.facts.map(factWords);
	const schools = facts.filter((f) => /school/.test(f));
	return [
		...(p.price ? [`${p.price} median price`] : []),
		...schools,
		...facts.filter((f) => !schools.includes(f)),
	];
}

export type PickFilter = "all" | PickStatusTone;

/** The lists a state filter keeps (phase902, the Agent tab's Community Picks). */
export const picksIn = (picks: readonly PickListItem[], filter: PickFilter) =>
	filter === "all"
		? [...picks]
		: picks.filter((p) => pickStatus(p).tone === filter);
