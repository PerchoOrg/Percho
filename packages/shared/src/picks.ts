/**
 * Community Picks (phase888, phase893) — what both apps must word alike: the
 * letter an agent's list opens with, drafted for them to change, and the
 * limits of a list.
 *
 * Owner, 2026-12-10, on `/demos/client-picks-v3`: the title and note should
 * read as the agent's own (「title 和note再想想更显得诚意一些」) — the client
 * named, "I", the agent's signature; the word is "community" throughout
 * (phase879). Pure.
 */

/** At most this many communities in one list (owner: 「一次最多可以选10个分享」). */
export const PICKS_MAX = 10;

/** A "why I picked it" line, at most. */
export const PICKS_REASON_MAX = 200;

/**
 * How the letter greets them: "Marcus" for "Marcus Reed", "Lily & Tom" for
 * "Lily & Tom Chen" — a couple keeps both first names and drops the shared
 * last name.
 */
export function greetingName(clientName: string): string {
	const words = clientName.trim().split(/\s+/).filter(Boolean);
	const joined = words.findIndex((w) => w === "&" || w.toLowerCase() === "and");
	if (joined > 0) {
		// "Lily & Tom Chen" → "Lily & Tom"; "Lily & Tom" stays.
		return words.slice(0, Math.min(words.length, joined + 2)).join(" ");
	}
	return words[0] ?? clientName.trim();
}

/** "Lily & Tom, 4 communities I'd love to show you" */
export function letterTitle(clientName: string, count: number): string {
	const n = count === 1 ? "a community" : `${count} communities`;
	return `${greetingName(clientName)}, ${n} I'd love to show you`;
}

/** The note, drafted in the agent's voice and signed with their first name. */
export function letterNote(clientName: string, agentName: string): string {
	const agentFirst = agentName.trim().split(/\s+/)[0] ?? agentName.trim();
	return [
		`Hi ${greetingName(clientName)},`,
		"",
		"I went through these myself with what you told me in mind, and left a line under each one on why I picked it. Watch the tours when you have ten minutes, tap ♥ on the ones you'd like to see in person, and I'll set up the visits.",
		"",
		`— ${agentFirst}`,
	].join("\n");
}
