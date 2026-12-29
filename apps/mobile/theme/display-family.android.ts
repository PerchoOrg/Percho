/**
 * Android's editorial serif: the system's own `serif`, which is Noto Serif.
 *
 * Android has no New York, and a family name it does not know falls back to
 * the sans — every title, name and price was in Roboto. Noto Serif has what
 * the choice of New York was about (`tokens.ts`): LINING figures, so
 * `$968,000` is one flat row, and a true bold. Nothing to bundle.
 *
 * A film's subtitle lines are first cut to New York's widths
 * (`scripts/render-worker/captions.py`). Measured against that table over
 * two films' 96 lines: Noto Serif Regular sets them 4% narrower (never
 * wider), Bold 1.6% wider on average and 3.9% at most — inside what the
 * card's own shrink-to-fit takes up, so the lines are drawn as they are cut.
 */
export const DISPLAY_FAMILY = "serif" as const;
/**
 * A subtitle's width against the table in `lib/feed/subtitles.ts`, which is the
 * iPhone's face: New York is 4.5% wider than it over the films' lines, and Noto
 * Serif Bold 1.6% wider than New York.
 */
export const SUBTITLE_WIDTH = 1.06;
