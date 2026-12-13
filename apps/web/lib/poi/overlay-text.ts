/**
 * Words laid over a photo (phase971).
 *
 * A school's or a city's site often posts a photo as a news graphic — a
 * headline across the bottom, a web address, a logo in each corner. Braselton's
 * film showed West Jackson Middle School that way (2026-12-12). Owner, on the
 * cleaned one: 「发现有文字主动去除文字」.
 *
 * The tagger asks for them in its one call (`ai_tags.text`); the render
 * worker's enhance job cuts a headline band off and paints a corner logo out
 * of the enhanced file (`scripts/render-worker/untext.py`). The original
 * upload is never touched.
 */

/** Pasted into the tagger's prompt. */
export const TEXT_RULES = `Words, logos or a web address ADDED ON TOP of the photo afterwards — a news graphic's headline, a caption band, a URL, a watermark, a logo pasted in a corner. Give the box of each block, [ymin, xmin, ymax, xmax] 0-1000. A sign, a storefront's letters, a banner, a scoreboard or a school's name on its building is part of the scene: NOT text. Most photos have none: "text": [].`;

/** At most this many blocks: a frame carrying more is a flyer, not a photo. */
const MAX_BLOCKS = 6;

/**
 * The model's blocks of words as boxes [ymin, xmin, ymax, xmax] on 0-1000,
 * the form `untext.py` reads. Anything malformed is dropped. PURE.
 */
export function textFromModel(value: unknown): number[][] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (b): b is number[] =>
        Array.isArray(b) &&
        b.length === 4 &&
        b.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000),
    )
    .filter(
      ([ymin, xmin, ymax, xmax]) =>
        (ymax as number) > (ymin as number) && (xmax as number) > (xmin as number),
    )
    .slice(0, MAX_BLOCKS)
    .map((b) => b.map((n) => Math.round(n)));
}

/**
 * A photo tagged before the tagger was asked for words (phase971) has no
 * `text` at all, so nothing ever took its words out — Cherokee Bluff High's
 * aerial "with overlaid text and logo" played in Village at Deaton Creek's
 * plan (owner on the batch-1 board, phase1031: 「12 去文字」). Its own
 * description says so; such a photo is tagged again. PURE.
 */
const SAYS_OVERLAY =
  /\b(overlaid|overlay|superimposed|watermark(ed)?|caption(ed)?|headline|text (banner|band|box)|with (the )?(text|logo|words)( and (a )?logo)?)\b/i;
export function needsWordsAsked(tags: unknown): boolean {
  if (!tags || typeof tags !== 'object') return false;
  const t = tags as { text?: unknown; description?: unknown };
  return (
    t.text === undefined && typeof t.description === 'string' && SAYS_OVERLAY.test(t.description)
  );
}
