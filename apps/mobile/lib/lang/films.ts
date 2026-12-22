/**
 * The subtitles in the buyer's language, by the film's own id (phase1123).
 * A film without them — cut in the last hour — shows its English ones.
 */
import { filmUid } from "@percho/shared/lang-served";
import type { FilmSubtitle } from "@percho/shared/subtitles";
import { create } from "zustand";

interface FilmsState {
	films: Readonly<Record<string, readonly FilmSubtitle[]>>;
}

export const useTranslatedFilms = create<FilmsState>()(() => ({ films: {} }));

/** A film's subtitles as they are to be shown. */
export function useSubtitles(
	videoUrl: string | undefined,
	english: readonly FilmSubtitle[],
): readonly FilmSubtitle[] {
	const uid = filmUid(videoUrl);
	return useTranslatedFilms((s) => (uid ? s.films[uid] : undefined)) ?? english;
}
