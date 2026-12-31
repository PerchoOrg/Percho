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
import { LEGAL_REASON_PREFIX } from '@/lib/cities/photo-verdict';

/** Pasted into the tagger's prompt. */
export const TEXT_RULES = `Words, logos or a web address ADDED ON TOP of the photo afterwards — a news graphic's headline, a caption band, a URL, a watermark, a logo pasted in a corner. Give the box of each block, [ymin, xmin, ymax, xmax] 0-1000. A sign, a storefront's letters, a banner, a scoreboard or a school's name on its building is part of the scene: NOT text. Most photos have none: "text": [].`;

/**
 * Whose words they are (phase1594). A photographer's name or another firm's
 * mark is not words to take out: the picture is not used. Until then the
 * enhance job painted them over like any others — "Kennedy Jenkins" on Terrell
 * Mill Park, "© VHT Studios" on a gym, 23 photographs in 33 films. Owner
 * 2026-12-31, on those: 「换掉这些署名的照片」, and none of the kind after.
 *
 * Pasted into the tagger's prompt after `TEXT_RULES`. The answer is kept as
 * `ai_tags.signed` and the photo refused everywhere (`SIGNED_REFUSAL`).
 */
export const SIGNED_RULES = `Whose words are they? Take every block above, wherever it lies, and look once more along the four edges and into the corners, where a name is often small and pale. If one is somebody's MARK on the picture — a photographer's or a studio's name or signature, "photo by", a credit, a ©, an account's name (@…, TikTok), a web address laid over it, the logo of a contractor, a broker, a listing service, a stock agency or any other business — copy its words here, and give its box in "text" as well. The place's own name or logo, a headline, a caption, a label, a date, and the letters on a sign, a vehicle or a shirt in the scene are not such a mark: "signed": null.`;

/** Binds every community, city and metro area (`bindsEveryCity`). */
export const SIGNED_REFUSAL = `${LEGAL_REASON_PREFIX}a photographer's name or another firm's mark on it`;

/**
 * What a phone stamps by itself ("Galaxy S24", "shot on moto g stylus"). With
 * somebody's name in it ("Donnette's Galaxy S25", "… by J") it is their mark.
 */
const PHONE_STAMP = /^(shot on (?!.*\bby\b)\S.*|(samsung )?galaxy (\w+ )?\w*\d\w*( \w+){0,2})$/i;
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The model's answer to `SIGNED_RULES`: the words of the mark, or null. A
 * phone's stamp and the place's own name are no mark whatever it says — told so
 * in the prompt it named them more often, not less — and stay words to take
 * out. PURE.
 */
export function signedFromModel(value: unknown, place: string | null): string | null {
  const words = typeof value === 'string' ? value.trim().slice(0, 120) : '';
  if (words === '' || /^(null|none)$/i.test(words) || PHONE_STAMP.test(words)) return null;
  const mark = letters(words);
  return mark.length >= 4 && letters(place ?? '').includes(mark) ? null : words;
}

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
