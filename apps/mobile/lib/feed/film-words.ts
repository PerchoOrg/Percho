/**
 * What a card draws over its film, as the server sends it
 * (`GET /api/mobile/film/<uid>`, phase1593). PURE.
 */
import type { FilmSubtitle } from "@percho/shared/subtitles";
import { tourSegments } from "./pool-dto";
import { parseSubtitles } from "./subtitles";

export interface FilmOver {
	/** One entry a place, for the bar and the label at the top left. */
	segments: ReturnType<typeof tourSegments>;
	/** The narrator's words, a phrase at a time. */
	subtitles: FilmSubtitle[];
	/** The same in the buyer's language; empty where the film has none in it. */
	said: FilmSubtitle[];
	/** Who took each Google photo. */
	credits: FilmSubtitle[];
}

export function parseFilmWords(answer: unknown): FilmOver | null {
	if (typeof answer !== "object" || answer === null) return null;
	const a = answer as {
		segments?: unknown;
		subtitles?: unknown;
		frameCredits?: unknown;
		inLang?: { subtitles?: unknown } | null;
	};
	if (!Array.isArray(a.segments)) return null;
	return {
		segments: tourSegments(a.segments),
		subtitles: parseSubtitles(a.subtitles),
		said: parseSubtitles(a.inLang?.subtitles),
		credits: parseSubtitles(a.frameCredits),
	};
}
