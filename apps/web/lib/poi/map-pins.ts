/**
 * Map pins drawn over a photo (phase963.2).
 *
 * Aerials on a city's or a community's own site sometimes carry a map pin —
 * a red teardrop, a white dot-in-circle — marking a lot or an office.
 * Woodstock's film showed two (2026-12-11). Owner, on the sample with them
 * taken out: 「以后检测到针 就用同样的方法修复」.
 *
 * The tagger asks for them in its one call (`ai_tags.pins`); the render
 * worker's enhance job paints them out of the enhanced file with LaMa
 * (`scripts/render-worker/unpin.py`). The original upload is never touched.
 */

/** Pasted into the tagger's prompt. */
export const PIN_RULES = `A map pin, location marker or similar map-style icon DRAWN ON TOP of the photo — a graphic added after it was taken: a teardrop pin, a dot-in-circle marker. Give the box of each, [ymin, xmin, ymax, xmax] 0-1000. Signs, logos, flags and text that are physically part of the scene are NOT pins. Most photos have none: "pins": [].`;

/** At most this many: a photo carrying more is a map, not a photo with a pin. */
const MAX_PINS = 4;

/**
 * A pin's box at its largest, on 0-1000: a fifth of the frame wide, three
 * tenths tall. A teardrop is taller than it is wide, and on a 3:2 photo a
 * listing's own pin runs to a quarter of the height — a fifth both ways
 * (until phase1063.16) dropped the red pin on all three of Old Town Suwanee's
 * aerials (215, 219 and 246 tall), and the board showed them with it.
 */
const MAX_WIDE = 200;
const MAX_TALL = 300;

/**
 * The model's pins as boxes [ymin, xmin, ymax, xmax] on 0-1000, the form
 * `unpin.py` reads. Anything malformed is dropped; a box wider than
 * `MAX_WIDE` or taller than `MAX_TALL` is no pin. PURE.
 */
export function pinsFromModel(value: unknown): number[][] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (b): b is number[] =>
        Array.isArray(b) &&
        b.length === 4 &&
        b.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000),
    )
    .filter(([ymin, xmin, ymax, xmax]) => {
      const h = (ymax as number) - (ymin as number);
      const w = (xmax as number) - (xmin as number);
      return h > 0 && w > 0 && h <= MAX_TALL && w <= MAX_WIDE;
    })
    .slice(0, MAX_PINS)
    .map((b) => b.map((n) => Math.round(n)));
}
