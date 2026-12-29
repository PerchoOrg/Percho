/**
 * The editorial serif's family name (`fonts.display`), by platform.
 *
 * This file is iOS's, and what `tsc` and vitest read: "New York", the system
 * serif Core Text registers. Metro reads `display-family.android.ts` in its
 * place when it bundles for Android, where there is no New York. A sibling
 * file and not `Platform.select`, because `theme/` is plain token data the
 * tests load with no React Native (`typography.ts` has the long version).
 */
export const DISPLAY_FAMILY = "New York" as const;
/** How wide a subtitle is drawn, against the table in `lib/feed/subtitles.ts`. */
export const SUBTITLE_WIDTH = 1;
