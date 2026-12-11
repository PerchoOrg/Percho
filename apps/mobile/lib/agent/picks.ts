/**
 * What a Community Picks list says about itself on the agent's screens
 * (phase888) — the lines under a client's name. Pure.
 */
import type { PlaceGlance } from "@percho/shared/glance";
import { greetingName } from "@percho/shared/picks";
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

/** "5 communities · opened 2 h ago", or "… · not opened yet". */
export function pickLine(p: PickListItem, now = Date.now()): string {
	const places = `${p.communities} ${p.communities === 1 ? "community" : "communities"}`;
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
export function homeSpecs(h: {
	beds: number | null;
	baths: number | null;
	sqft: number | null;
}): string {
	return [
		h.beds ? `${h.beds} bd` : null,
		h.baths ? `${h.baths} ba` : null,
		h.sqft ? `${h.sqft.toLocaleString("en-US")} sq ft` : null,
	]
		.filter(Boolean)
		.join(" · ");
}

/** What the agent sends with new homes: the message, then the list's link. */
export function sendText(message: string, url: string): string {
	const said = message.trim();
	return said ? `${said}\n\n${url}` : url;
}

export function initials(name: string): string {
	return name
		.split(/\s+/)
		.filter((w) => /^[A-Za-z]/.test(w))
		.slice(0, 2)
		.map((w) => w.charAt(0).toUpperCase())
		.join("");
}

/** New homes waiting first, then the latest; closed lists last. */
export function picksInOrder(picks: readonly PickListItem[]): PickListItem[] {
	const rank = (p: PickListItem) => (p.closed ? 2 : p.newHomes > 0 ? 0 : 1);
	return [...picks].sort(
		(a, b) =>
			rank(a) - rank(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
	);
}

export type PickStatusTone = "act" | "open" | "wait" | "closed";

/**
 * The label at a list's top right (phase894; owner: S1 + S3 off
 * `/demos/client-picks-v3`): new homes to send first — the one that asks for
 * the agent — then opened, not opened, closed.
 */
export function pickStatus(p: PickListItem): {
	label: string;
	tone: PickStatusTone;
} {
	if (p.closed) return { label: "Closed", tone: "closed" };
	if (p.newHomes > 0) {
		return {
			label: `${p.newHomes} new ${p.newHomes === 1 ? "home" : "homes"}`,
			tone: "act",
		};
	}
	if (p.openedAt) return { label: "Opened", tone: "open" };
	return { label: "Not opened", tone: "wait" };
}

/** The line under the client's name: when it was opened, else when it was sent; notes. */
export function pickWhen(p: PickListItem, now = Date.now()): string {
	const when = p.openedAt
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
	if (!p.openedAt) return `Sent ${ago(p.createdAt, now)}`;
	const answered = [
		p.liked > 0 ? `♥ ${p.liked}` : null,
		p.passed > 0 ? `✕ ${p.passed}` : null,
		p.notes > 0 ? `${p.notes} ${p.notes === 1 ? "note" : "notes"}` : null,
	].filter(Boolean);
	const watched = `watched ${p.watched} of ${p.communities}`;
	return answered.length > 0
		? [...answered, watched].join(" · ")
		: `Opened ${ago(p.openedAt, now)} · ${watched}`;
}

/** The first line under a client's name: the picks' name, else the list's title. */
export const pickName = (p: PickListItem) => p.savedName || p.title;

/**
 * What a new list of picks is called until the agent names it (phase902;
 * owner: 「根据client名字自动起一个picks name 允许修改」): who it is for, then
 * the places and budget — "For Lily & Tom · Suwanee under $750K".
 */
export function autoPicksName(
	clients: readonly string[],
	placesAndBudget: string,
): string {
	const names = clients.map(greetingName);
	const who =
		names.length <= 1
			? (names[0] ?? "")
			: `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
	if (!who) return placesAndBudget;
	return placesAndBudget ? `For ${who} · ${placesAndBudget}` : `For ${who}`;
}

/**
 * A place's three figures on one line (phase902; owner: 「三个数字放一行 不然太乱」):
 * "$523K–$810K · A+ schools · 6 min to I-85".
 */
export const figuresLine = (price: string | null, facts: readonly string[]) =>
	[price, ...facts].filter(Boolean).join(" · ");

/** The same from a place's glance, as a card prints it (a city's, in the City picker). */
export function glanceLine(glance: PlaceGlance | undefined): string {
	let price: string | null = null;
	const facts: string[] = [];
	for (const cell of glance?.named ?? glance?.cells ?? []) {
		if (cell.topic === "potential" && price === null) price = cell.value;
		else facts.push(`${cell.value} ${cell.label}`);
	}
	return figuresLine(price, facts);
}

export type PickFilter = "all" | PickStatusTone;

/** The lists a state filter keeps (phase902, the Agent tab's Community Picks). */
export const picksIn = (picks: readonly PickListItem[], filter: PickFilter) =>
	filter === "all"
		? [...picks]
		: picks.filter((p) => pickStatus(p).tone === filter);
