/**
 * Who took each Google photo a film shows, on the frame while it shows
 * (phase1067).
 *
 * Google's Places policies: credit the author wherever a Places photo is
 * displayed. Until now the credit was a list at the foot of the community page
 * (`lib/communities/film-credits.ts`). Owner 2026-12-19: on the frame, bottom
 * right, the author only — 「google photo： 作者 紧靠右下角」. Burned into the
 * film it could not sit in the corner everywhere: the card and the full-screen
 * player crop a film differently and keep different controls at the bottom, so
 * the phone draws it, as it draws the place label and the subtitles.
 *
 * `credit` is written on each clip of `ordered_clips` when the film is
 * assembled (`creditsOf`, `tour-steps/assemble.ts`; older films by
 * `scripts/admin/backfill-photo-credits.ts`), and turned here into stretches
 * of the film, timed as fractions as the subtitles are.
 */
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { TOUR_XFADE_S, filmSeconds } from './tour-segments';

/** The author to credit for a photo: Google's first author, for a Google photo only. PURE. */
export function creditOf(photo: { source?: string | null; attribution?: unknown }): string | null {
  if (photo.source !== 'google_places') return null;
  const authors = (photo.attribution as { authorAttributions?: unknown } | null)
    ?.authorAttributions;
  if (!Array.isArray(authors)) return null;
  const name = (authors[0] as { displayName?: unknown } | undefined)?.displayName;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

const round = (x: number) => Math.round(x * 10000) / 10000;

/**
 * The film's credits as the phone gets them: one per clip that shows a Google
 * photo, from where the clip is in full view to where the next begins to come
 * in, as fractions of the film. `[]` when no clip carries a credit or the clip
 * list cannot be read. PURE.
 */
export function photoCredits(
  orderedClips: unknown,
  /** The film without its end card, as `filmSeconds`. */
  body = false,
  xfade = TOUR_XFADE_S,
): FilmSubtitle[] {
  const seconds = filmSeconds(orderedClips, body, xfade);
  if (!seconds || !Array.isArray(orderedClips)) return [];
  const out: FilmSubtitle[] = [];
  let start = 0;
  let first = true;
  for (const raw of orderedClips) {
    const c = (raw ?? {}) as { skipped?: unknown; duration_s?: unknown; credit?: unknown };
    if (c.skipped === true) continue;
    const d = typeof c.duration_s === 'number' ? c.duration_s : 0;
    if (!first) start -= xfade;
    first = false;
    const from = start + (start > 0 ? xfade / 2 : 0);
    const to = start + d - xfade / 2;
    if (typeof c.credit === 'string' && c.credit.trim() && to > from) {
      out.push({
        from: round(Math.min(from / seconds, 1)),
        to: round(Math.min(to / seconds, 1)),
        text: c.credit.trim(),
      });
    }
    start += d;
  }
  return out;
}
