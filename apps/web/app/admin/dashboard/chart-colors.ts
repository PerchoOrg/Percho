/**
 * The Dashboard's mark colours. Apart from `charts.tsx` because the page — a
 * server component — reads them too, and a client module's constants do not
 * cross that line.
 */

/**
 * Series colours for the one chart with three lines. The first three slots of
 * the validated categorical palette, checked against this page's card surface
 * (`validate_palette.js`, light, #fbf8f3 — the card surface before phase1033's white): all gates pass; the third is under
 * 3:1 on the surface, which is why every line also carries its name and last
 * figure in words.
 */
export const SERIES_COLORS = ['#2a78d6', '#eb6834', '#1baf7a'] as const;
export const BRAND_GREEN = '#0E4534';
