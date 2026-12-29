/**
 * The subtitles in the buyer's language, by the film's own id (phase1123).
 * A film without them — cut in the last hour — shows its English ones.
 */
import type { FilmSubtitle } from "@percho/shared/subtitles";
import { create } from "zustand";

interface FilmsState {
	films: Readonly<Record<string, readonly FilmSubtitle[]>>;
}

export const useTranslatedFilms = create<FilmsState>()(() => ({ films: {} }));
