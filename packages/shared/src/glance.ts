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

/**
 * The cell that is what homes cost. By its words, not its topic: a topic is
 * the sheet a figure opens, and a city's people open the same one
 * (phase1113) — read by topic, "86K" stood as the price of every city in
 * Community Picks (phase1121).
 */
export const isPriceCell = (cell: Pick<GlanceCell, 'label'>): boolean =>
  /\bprice\b/.test(cell.label);

/** The card's figures as a tile prints them: the price apart, the rest as short phrases. */
export function tourFigures(glance: PlaceGlance | undefined): {
  price: string | null;
  facts: string[];
} {
  let price: string | null = null;
  const facts: string[] = [];
  for (const cell of glance?.named ?? glance?.cells ?? []) {
    if (price === null && isPriceCell(cell)) price = cell.value;
    else facts.push(`${cell.value} ${cell.label}`);
  }
  return { price, facts };
}

/**
 * The most figures a phone keeps from a card's glance: four since phase1103.5,
 * when a community's row gained its HOA fee — at three the phone dropped it
 * while the server sent it (owner, 2026-12-21: 「还是没看到hoa 在卡片上方」).
 */
export const GLANCE_MAX_CELLS = 4;

/** School letters, best first — the scale behind the cards' words (none below B−). */
export const SCHOOL_GRADES = ['A+', 'A', 'A−', 'B+', 'B', 'B−', 'C+', 'C', 'C−', 'D', 'F'] as const;

/**
 * What the cards print for a school standing since phase1100, by
 * `SCHOOL_GRADES` index (owner, 2026-12-21: 「学区用abcd感觉不好 有没有替代方案？
 * 比如 great excellent等等」, then 「做」 off `/demos/school-rating-words-v1`).
 * The letters' steps, the three B's as one word.
 */
export const SCHOOL_WORDS = ['Top-rated', 'Excellent', 'Great', 'Good', 'Good', 'Good'] as const;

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

/**
 * "Great" → 2; "Good" → 3, the best of the B's it stands for. A letter is
 * still read ("A−" → 2): a server older than the words sends letters. Null for
 * anything else.
 */
export function gradeIndexOf(value: string): number | null {
  const letter = (SCHOOL_GRADES as readonly string[]).indexOf(value);
  if (letter !== -1) return letter;
  const word = (SCHOOL_WORDS as readonly string[]).indexOf(value);
  return word === -1 ? null : word;
}

/** A grade index as the cards print it: 4 → "Good"; null below B−. */
export function gradeWord(index: number): string | null {
  return SCHOOL_WORDS[index] ?? null;
}
