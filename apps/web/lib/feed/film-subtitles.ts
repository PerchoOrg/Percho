import { filmSeconds } from '@/lib/feed/tour-segments';
/**
 * A film's subtitles as the phone gets them (phase990).
 *
 * The render worker writes `narration.cues` when it voices a city or community
 * film — each phrase with its seconds on the film's clock
 * (`scripts/render-worker/captions.py`). The phone reads playback as a fraction
 * of the film, as it does for the place labels, so the seconds are turned into
 * fractions of the same length `tour-segments.ts` measures (within 0.01 s of
 * the Stream file's own on the films checked: Waterhaven 61.63, Woodstock 100.0).
 *
 * Callers read `narration->cues` alone (`cues:narration->cues`): the feed
 * reads every ready film on each request, and the script's text is not needed.
 *
 * `[]` for a film with no cues — cut before phase990 and not backfilled, an
 * agent's Spotlight, or a row this cannot read. The phone then shows the
 * film's name, as before.
 */
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';

const cueSchema = z.object({
  start_s: z.number().nonnegative(),
  end_s: z.number().nonnegative(),
  text: z.string().trim().min(1),
  starts: z.literal(true).optional().catch(undefined),
  punctuated: z.string().trim().min(1).optional().catch(undefined),
});
const cuesSchema = z.array(z.unknown());

const round = (x: number) => Math.round(x * 10000) / 10000;

export function filmSubtitles(
  /** `narration.cues` as stored; anything else is no subtitles. */
  cues: unknown,
  orderedClips: unknown,
  /** The film without its end card — Percho's films are the same length either way. */
  body = false,
): FilmSubtitle[] {
  const parsed = cuesSchema.safeParse(cues);
  if (!parsed.success) return [];
  const seconds = filmSeconds(orderedClips, body);
  if (!seconds) return [];
  const out: FilmSubtitle[] = [];
  for (const raw of parsed.data) {
    const cue = cueSchema.safeParse(raw);
    // One unreadable phrase is left out; the rest still match their words.
    if (!cue.success || cue.data.end_s <= cue.data.start_s) continue;
    out.push({
      from: round(Math.min(cue.data.start_s / seconds, 1)),
      to: round(Math.min(cue.data.end_s / seconds, 1)),
      text: cue.data.text,
      ...(cue.data.starts ? { starts: true as const } : {}),
      ...(cue.data.punctuated ? { punctuated: cue.data.punctuated } : {}),
    });
  }
  return out.sort((a, b) => a.from - b.from);
}
