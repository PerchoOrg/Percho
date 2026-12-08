/**
 * What the feed prints above a card (phase378): one line for the place and up
 * to three figures the film cannot show.
 *
 * Built by the server for every filmed community and city on
 * `/api/mobile/feed` (`apps/web/lib/feed/glance.ts`) and drawn as sent, so
 * which figures a card carries, and how each is worded, changes without an app
 * release.
 *
 * A figure is real or absent. A card whose profile lacks one carries fewer
 * cells — never a placeholder.
 */

/**
 * The part of the place's Explore page a figure opens, named as the page's
 * tiles are (owner 2026-11-22: "safety, schools, convenience, potential, cost").
 */
export type GlanceTopic = 'safety' | 'schools' | 'convenience' | 'potential' | 'cost';

export const GLANCE_TOPICS: readonly GlanceTopic[] = [
  'safety',
  'schools',
  'convenience',
  'potential',
  'cost',
];

export interface GlanceCell {
  /** The figure as printed: "$747K", "Top 1–7%", "26 mi". */
  value: string;
  /** What it is a figure of, in a few words: "ZIP 30005 homes". */
  label: string;
  /** Absent → the figure is text, not a way in. */
  topic?: GlanceTopic;
}

export interface PlaceGlance {
  /** "Alpharetta" · "Fulton County" — the second half is absent when unknown. */
  place: { lead: string; rest?: string };
  /** Three at most, in the order they are drawn. */
  cells: GlanceCell[];
  /**
   * The same three for a block that opens on the place's NAME (phase795): each
   * `cells` with the price as the range homes here sell in, under words that
   * say it is the place's. The other two are `cells`' own (owner, 2026-12-08:
   * 「除了home price range 其他两个先不变」). Communities only; absent from an
   * older server, and a phone that does not know it draws `cells`.
   */
  named?: GlanceCell[];
}

export const GLANCE_MAX_CELLS = 3;

/** School letters, best first — the scale the cards print (none below B−). */
export const SCHOOL_GRADES = ['A+', 'A', 'A−', 'B+', 'B', 'B−', 'C+', 'C', 'C−', 'D', 'F'] as const;

/** "$1.4M" → 1400000, "$640K" → 640000; null for anything else. */
export function dollarsOf(value: string): number | null {
  const m = /^\$([\d.]+)\s*([KM])?$/.exec(value.trim());
  if (!m) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return null;
  return n * (m[2] === 'M' ? 1_000_000 : m[2] === 'K' ? 1_000 : 1);
}

/** "16 min" → 16; null for anything else. */
export function minutesOf(value: string): number | null {
  const m = /^(\d+)\s*min$/.exec(value.trim());
  return m ? Number(m[1]) : null;
}

/** "A−" → 2; null for anything that is not a printed letter. */
export function gradeIndexOf(value: string): number | null {
  const i = (SCHOOL_GRADES as readonly string[]).indexOf(value);
  return i === -1 ? null : i;
}
