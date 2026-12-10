/**
 * What a Community Picks list says about itself on the agent's screens
 * (phase888) — the lines under a client's name. Pure.
 */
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
