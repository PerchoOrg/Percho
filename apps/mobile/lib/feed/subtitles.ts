/**
 * A film's subtitles off the wire (phase990): `subtitles` on a community or
 * city card, and on the community and city pages. The server's shape is
 * `@percho/shared/subtitles`.
 *
 * Checked a phrase at a time: a bad one is left out and the rest still show
 * over the words they belong to. A film with none shows its name, as before.
 */
import { type SpokenLine, fillLines } from "@percho/shared/subtitle-lines";
import type { FilmSubtitle } from "@percho/shared/subtitles";

export function parseSubtitles(v: unknown): FilmSubtitle[] {
	if (!Array.isArray(v)) return [];
	const out: FilmSubtitle[] = [];
	for (const raw of v) {
		if (typeof raw !== "object" || raw === null) continue;
		const r = raw as Record<string, unknown>;
		const { from, to, text, starts, punctuated } = r;
		if (typeof from !== "number" || typeof to !== "number") continue;
		if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
		if (from < 0 || to > 1 || to <= from) continue;
		if (typeof text !== "string" || text.trim() === "") continue;
		out.push({
			from,
			to,
			text: text.trim(),
			...(starts === true ? { starts: true as const } : {}),
			...(typeof punctuated === "string" && punctuated.trim() !== ""
				? { punctuated: punctuated.trim() }
				: {}),
		});
	}
	return out.sort((a, b) => a.from - b.from);
}

/** The size a subtitle is drawn at, on the card and on the Explore page. */
export const SUBTITLE_SIZE = 15;

/**
 * How wide each letter of a subtitle is, in ems of its size: the system's face,
 * semibold, at 15 pt — what an iPhone draws, "New York" not being there under
 * that name (his capture of 2026-12-29: "Older homes surround" 159 pt, 160 by
 * this table). Measured in Chrome from the Mac's own copy of the face.
 */
const ADVANCE = new Map(
	(
		[
			[0.25, " "],
			[0.258, "ij"],
			[0.265, "l"],
			[0.286, "I"],
			[0.309, "/"],
			[0.315, "'’.,:;·"],
			[0.326, "!¡"],
			[0.377, "f"],
			[0.38, "t"],
			[0.401, "r"],
			[0.464, "-°"],
			[0.48, "1"],
			[0.527, "¿"],
			[0.537, "s"],
			[0.542, "z"],
			[0.546, "x"],
			[0.554, "v"],
			[0.562, "a"],
			[0.563, "cy"],
			[0.564, "J"],
			[0.566, "k"],
			[0.57, "L"],
			[0.573, "F"],
			[0.575, "e"],
			[0.577, "7"],
			[0.594, "o"],
			[0.597, "nu"],
			[0.598, "E"],
			[0.602, "h"],
			[0.614, "2"],
			[0.618, "g"],
			[0.619, "pq"],
			[0.624, "bd"],
			[0.633, "5"],
			[0.636, "T"],
			[0.639, "3"],
			[0.642, "$+"],
			[0.645, "P"],
			[0.647, "S"],
			[0.651, "0"],
			[0.652, "69"],
			[0.655, "Z"],
			[0.657, "4"],
			[0.66, "8"],
			[0.665, "R"],
			[0.666, "B"],
			[0.675, "Y"],
			[0.677, "K"],
			[0.69, "V"],
			[0.697, "AX"],
			[0.717, "C"],
			[0.718, "&"],
			[0.725, "D"],
			[0.737, "U"],
			[0.74, "G"],
			[0.744, "N"],
			[0.754, "H"],
			[0.766, "OQ"],
			[0.807, "w"],
			[0.88, "M"],
			[0.896, "m"],
			[0.98, "W"],
			[0.983, "%"],
		] as const
	).flatMap(([em, letters]) => [...letters].map((ch) => [ch, em] as const)),
);

/** How wide a line is, in ems of its size. An accent takes no room of its own. */
export function subtitleEm(text: string): number {
	let em = 0;
	for (const ch of text) {
		if (/[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/.test(ch)) em += 1;
		else if (/[\uac00-\ud7a3]/.test(ch)) em += 0.87;
		else
			em += ADVANCE.get(ch) ?? ADVANCE.get(ch.normalize("NFD")[0] ?? "") ?? 0.6;
	}
	return em;
}

/**
 * How far a line may run over its room (phase1466): `adjustsFontSizeToFit` draws
 * it at 14.3 pt, not 15, sooner than send a word that nearly fits to the next.
 * A sentence's last line goes to 13.9, so that no word is left alone.
 */
const LINE_OVER = 1.05;
const LAST_LINE_OVER = 1.08;

/**
 * The lines as wide as this phone has room for (phase1451; owner, 2026-12-29:
 * 「能不能根据手机实际宽度动态调整呢」). The worker cuts them for the narrowest
 * card; here a sentence's are joined and filled again, its remainder last.
 *
 * `english` says where the sentences start: a line in another language stands
 * for a run of the English ones and starts where the first of them does. Films
 * whose cues do not say it are shown as they were cut.
 */
export function laidSubtitles(
	words: readonly FilmSubtitle[],
	english: readonly FilmSubtitle[],
	maxEm: number,
): readonly FilmSubtitle[] {
	const starts = new Set(english.flatMap((s) => (s.starts ? [s.from] : [])));
	if (starts.size === 0) return words;
	const sentences: SpokenLine[][] = [];
	for (const { from, to, text, punctuated } of words) {
		if (sentences.length === 0 || starts.has(from)) sentences.push([]);
		sentences[sentences.length - 1]?.push([from, to, punctuated ?? text]);
	}
	return sentences.flatMap((sentence) =>
		fillLines(
			sentence,
			subtitleEm,
			maxEm * LINE_OVER,
			words === english,
			maxEm * LAST_LINE_OVER,
		).map(([from, to, text]) => ({ from, to, text })),
	);
}
