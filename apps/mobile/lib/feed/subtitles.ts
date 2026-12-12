/**
 * A film's subtitles off the wire (phase990): `subtitles` on a community or
 * city card, and on the community and city pages. The server's shape is
 * `@percho/shared/subtitles`.
 *
 * Checked a phrase at a time: a bad one is left out and the rest still show
 * over the words they belong to. A film with none shows its name, as before.
 */
import type { FilmSubtitle } from "@percho/shared/subtitles";

export function parseSubtitles(v: unknown): FilmSubtitle[] {
	if (!Array.isArray(v)) return [];
	const out: FilmSubtitle[] = [];
	for (const raw of v) {
		if (typeof raw !== "object" || raw === null) continue;
		const r = raw as Record<string, unknown>;
		const { from, to, text } = r;
		if (typeof from !== "number" || typeof to !== "number") continue;
		if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
		if (from < 0 || to > 1 || to <= from) continue;
		if (typeof text !== "string" || text.trim() === "") continue;
		out.push({ from, to, text: text.trim() });
	}
	return out.sort((a, b) => a.from - b.from);
}
