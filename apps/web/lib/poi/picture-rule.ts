/**
 * Which photos the tagger has judged AS PICTURES (phase1066). PURE.
 *
 * Until 2026-12-19 the tagger said what a photo showed and the rules after it
 * refused whole kinds — every plate, every room of a business, every dog —
 * because it could not be trusted to tell a good one from a bad one. The owner
 * went through 202 of what that refused and kept 60: 14 of 30 interiors, 7 of
 * 24 plates, 3 of 9 with a dog in them. The tagger's `usable` is now that
 * judgment (`vision-tagger.ts`, the PICTURE rule), and it stamps the photos it
 * has made it on. A photo with the stamp is held to `usable` and to nothing
 * about its kind; a photo without it has not been looked at that way yet and
 * keeps the old rule until it is tagged again (`photos:rejudge`).
 */
export const PICTURE_RULE = 2;

export function judgedAsPicture(tags: unknown): boolean {
  const rule = (tags as { picture_rule?: unknown } | null | undefined)?.picture_rule;
  return typeof rule === 'number' && rule >= PICTURE_RULE;
}

/** A photo so judged and scored this or better is one worth a film's time. */
export const STRONG_PICTURE_SCORE = 0.85;

/** A strong picture: judged as one, and scored `STRONG_PICTURE_SCORE` or better. PURE. */
export function isStrongPicture(p: { ai_tags?: unknown; ai_score?: number | null }): boolean {
  return judgedAsPicture(p.ai_tags) && (p.ai_score ?? 0) >= STRONG_PICTURE_SCORE;
}
