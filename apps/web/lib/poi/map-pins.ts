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
 * The model's pins as boxes [ymin, xmin, ymax, xmax] on 0-1000, the form
 * `unpin.py` reads. Anything malformed is dropped; a box over a fifth of the
 * frame on either side is no pin. PURE.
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
      return h > 0 && w > 0 && h <= 200 && w <= 200;
    })
    .slice(0, MAX_PINS)
    .map((b) => b.map((n) => Math.round(n)));
}
