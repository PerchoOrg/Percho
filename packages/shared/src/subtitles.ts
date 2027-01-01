/**
 * A city or community film's subtitles (phase990): the narrator's words, a
 * phrase at a time, shown in the card's lower left where the film's name was.
 *
 * Written by the render worker when it voices a film (`narration.cues`,
 * `scripts/render-worker/captions.py`) and sent with the film by the feed, the
 * community page and the city page (`apps/web/lib/feed/film-subtitles.ts`).
 * Timed as fractions of the film, like its place labels, so the phone reads
 * them off the same playback position.
 */
export interface FilmSubtitle {
  /** Where the phrase appears, as a fraction (0..1) of the film. */
  from: number;
  /** Where it leaves. */
  to: number;
  /** The words as spoken. */
  text: string;
  /** The first line of a sentence (phase1451); the phone lays a sentence's lines again. */
  starts?: true;
  /** The words with the script's commas, where they have any. */
  punctuated?: string;
}

/** The phrase on screen at `at` (0..1 of the film), or null between lines. */
export function subtitleAt(subtitles: readonly FilmSubtitle[], at: number): FilmSubtitle | null {
  for (const s of subtitles) {
    if (at < s.from) return null;
    if (at < s.to) return s;
  }
  return null;
}
