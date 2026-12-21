/**
 * A word for where a school stands among Georgia's — "Top-rated" for the top
 * 5%, then "Excellent", "Great", "Good" — on a letter scale, "A+" to "B−".
 *
 * Owner 2026-11-27, of the figures above a feed card: a city's graduation
 * rate reads the same on every city (94.8%–98.4% across seven), and "Top 4%"
 * wants reading — 「可不可以用学区评级抽象一点的」, then 「用字母」. The letter was
 * the figure; the standing it is a letter for stays beside it in words, so two
 * A's can still be told apart.
 *
 * WORDS, NOT LETTERS, since phase1100 (owner, 2026-12-21: 「学区用abcd感觉不好
 * 有没有替代方案？ 比如 great excellent等等」, then 「做」 off
 * `/demos/school-rating-words-v1`): a "B−" read as a poor mark, though it is
 * Georgia's top half. Same steps, the three B's one word (`SCHOOL_WORDS` in
 * `glance.ts`); the letters remain the steps a grade index counts.
 *
 * PERCHO'S OWN SCALE, not a publisher's and not the state's: Georgia stopped
 * grading its schools A–F in 2022-23, and Niche's and GreatSchools' grades are
 * licensed. It is a rewording of the "Top N%" a place's Explore page already
 * prints — the share of Georgia's schools at that level that score as well on
 * the state's tests — and a page that prints the letter says so.
 *
 * NOTHING BELOW B−. A "C" or a "D" on a place's schools is a verdict on the
 * place, which these pages do not give (`profile-build.ts`: no verdict line is
 * ever a low school score). Past the top half the standing is printed as it
 * was, "Top 58%", with no word — never "Average". Whether that should change
 * is the owner's call when a city that needs it is added; none of today's does.
 *
 * Shared, like `rank-share.ts`: the server words the feed's figure and the app
 * words the page, and the two must grade alike.
 */

import { gradeIndexOf, gradeWord } from './glance';

/** Best first: the letter for a standing in the top `within` percent. */
const SCALE: ReadonlyArray<{ within: number; grade: string }> = [
  { within: 5, grade: 'A+' },
  { within: 10, grade: 'A' },
  { within: 20, grade: 'A−' },
  { within: 30, grade: 'B+' },
  { within: 40, grade: 'B' },
  { within: 50, grade: 'B−' },
];

/** `share` is the N of "Top N%", 1–100. Null past the top half. */
export function schoolGrade(share: number): string | null {
  return SCALE.find((step) => share <= step.within)?.grade ?? null;
}

/** The same standing as the cards print it: "Top-rated" … "Good". Null past the top half. */
export function schoolWord(share: number): string | null {
  const index = gradeIndexOf(schoolGrade(share) ?? '');
  return index === null ? null : gradeWord(index);
}

/**
 * Where a city's typical school stands: the middle of its schools' shares,
 * every level together, as a whole percent. Null for a city with no scored
 * school.
 */
export function typicalShare(schools: ReadonlyArray<{ share: number }>): number | null {
  if (schools.length === 0) return null;
  const shares = schools.map((s) => s.share).sort((a, b) => a - b);
  const mid = Math.floor(shares.length / 2);
  const upper = shares[mid] ?? 0;
  const median = shares.length % 2 === 1 ? upper : ((shares[mid - 1] ?? upper) + upper) / 2;
  return Math.min(100, Math.max(1, Math.round(median)));
}

/** How a page that prints the word explains it. */
export const SCHOOL_GRADE_NOTE = schoolGradeNote();

/** The same note for a place ranked among another state's schools. */
export function schoolGradeNote(state = 'Georgia'): string {
  return `Percho's rating for a standing among ${state}'s schools: Top-rated is the top 5%, Excellent the top 10%, Great the top 20%, Good the top half.`;
}

const STATE_NAMES: Record<string, string> = { GA: 'Georgia', SC: 'South Carolina' };

/**
 * The state a rank row counts within, from its "of 676 in SC" — a community
 * outside Georgia (Fripp Island, phase514) is ranked among its own state's
 * schools, and the page has to say which.
 */
export function rankState(of: string | undefined): string {
  const code = /\bin ([A-Z]{2})$/.exec(of ?? '')?.[1];
  return (code && STATE_NAMES[code]) || 'Georgia';
}
