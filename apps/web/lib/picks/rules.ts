/**
 * Community Picks (phase888) — the rules, pure. See
 * `supabase/migrations/20261210230000_community_picks.sql` for the tables and
 * `lib/picks/server.ts` for the reads.
 *
 * A list holds communities; the homes under each are not stored with it but
 * read live: the Active homes there whose price is in the budget the agent
 * chose. A home in budget that the client has not been sent and the agent did
 * not pass over is new.
 */
import { randomBytes } from 'node:crypto';
import type { PickBrief } from '@/lib/zod/buyer-brief';
import {
  type FinderFilters,
  KIND_WORDS,
  LOT_MIN_OPTIONS,
  NO_FILTERS,
  PRICE_BANDS,
  type PriceBand,
  TRAIT_OPTIONS,
  WORK_LABEL,
  districtLabel,
  highKey,
  isHighKey,
  whereLabel,
  whereWords,
} from '@percho/shared/finder';
import { type HomeCommunity, type LiveHome, asksHome, homeFits } from '@percho/shared/finder-homes';
import { gradeWord } from '@percho/shared/glance';
import { budgetWords, listPriceWords } from '@percho/shared/picks';
import { type BriefHome, homeFitsBrief } from '../buyer-briefs/page';
import { schoolKey } from '../fmls-stats/facts';

export { budgetWords };

/** A stored answer, read safely. */
export const verdictOf = (value: string | null | undefined): 'like' | 'maybe' | 'pass' | null =>
  value === 'like' || value === 'maybe' || value === 'pass' ? value : null;

/** Inside one of the chosen price bands; any price when none is chosen. */
export function inBudget(price: number | null, bands: readonly PriceBand[]): boolean {
  if (bands.length === 0) return true;
  if (price === null) return false;
  return PRICE_BANDS.some((b) => bands.includes(b.value) && price >= b.from && price < b.to);
}

/**
 * A list's conditions. `by: 'homes'` marks one chosen by the homes for sale
 * (phase1653); in one from before it a home answers the price, the bedrooms
 * and the size, and the rest were its community's.
 */
export type HomeConditions = Partial<FinderFilters> & { by?: 'homes' | undefined };
export type ListHome = BriefHome & {
  sqft: number | null;
  /** As Filters read it, and what is usual where it is; none without a price. */
  live?: LiveHome | null;
  of?: HomeCommunity & { county: string | null };
};

/** The high school a list asks for that this home names, however its agent typed it. */
function highAsked(home: ListHome, where: readonly string[]): string | null {
  const school = schoolKey(home.high);
  const county = home.of?.county;
  if (!school || !county) return null;
  return (
    where.find(
      (key) =>
        isHighKey(key) &&
        key === highKey(whereLabel(key), county) &&
        schoolKey(whereLabel(key)) === school,
    ) ?? null
  );
}

/**
 * Whether a home for sale is one the list is about: everything it asks of a
 * home, by the rule its communities were chosen by. In a list from before
 * phase1653: its price, by the range or by the bands of a list made before
 * phase1127, and as many bedrooms and as large as was asked (owner, 2026-12-21,
 * told that a quarter of the homes for sale where "at least 4 bedrooms" passes
 * have fewer: 「其他的听你的建议」).
 */
export function homeFitsFilters(home: ListHome, filters: HomeConditions): boolean {
  if (filters.by === 'homes') {
    const asked = { ...NO_FILTERS, ...filters };
    return home.live && home.of
      ? homeFits({ ...home.live, high: highAsked(home, asked.where) }, asked, home.of)
      : false;
  }
  if (!inBudget(home.price, filters.price ?? [])) return false;
  const { budget, bedsMin, sqftMin } = filters;
  if (budget && (budget.min !== null || budget.max !== null)) {
    if (home.price === null) return false;
    if (budget.min !== null && home.price < budget.min) return false;
    if (budget.max !== null && home.price > budget.max) return false;
  }
  if (bedsMin != null && (home.beds ?? 0) < bedsMin) return false;
  return sqftMin == null || (home.sqft ?? 0) >= sqftMin;
}

/** Whether a list chosen by the homes for sale asks any of its homes but the price. */
const asksOfHomes = (filters: HomeConditions): boolean => {
  if (filters.by !== 'homes') return false;
  const asked = { ...NO_FILTERS, ...filters, budget: null };
  return (
    asksHome(asked) ||
    asked.amenities.includes('gated') ||
    (asked.where.length > 0 && asked.where.every(isHighKey))
  );
};

/** A list asks more of a home than its price, so "in your budget" does not say it. */
export const asksMoreThanPrice = (filters: HomeConditions): boolean =>
  filters.bedsMin != null || filters.sqftMin != null || asksOfHomes(filters);

/** A list asks nothing of a home, its price neither: there is no budget to be in (phase1645). */
export const asksNothing = (filters: HomeConditions): boolean =>
  !filters.price?.length &&
  filters.budget?.min == null &&
  filters.budget?.max == null &&
  !asksMoreThanPrice(filters);

/**
 * The homes a list shows and follows: those that fit its buyer's brief when it
 * holds one (phase1063), else those that answer its conditions.
 */
export function fitsList(
  home: ListHome,
  list: { filters: HomeConditions; brief: PickBrief | null },
): boolean {
  return list.brief ? homeFitsBrief(home, list.brief) : homeFitsFilters(home, list.filters);
}

/** The homes in budget that are neither sent nor passed over, in their order. */
export function newHomes(
  inBudgetIds: readonly string[],
  sent: readonly string[],
  skipped: readonly string[],
): string[] {
  const known = new Set([...sent, ...skipped]);
  return inBudgetIds.filter((id) => !known.has(id));
}

/** `list` with `more` added, each once, in the order first seen. */
export function withAdded(list: readonly string[], more: readonly string[]): string[] {
  return [...new Set([...list, ...more])];
}

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** The link's last part: ten letters and digits that read unambiguously (~49 bits). */
export function pickCode(): string {
  const bytes = randomBytes(10);
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const pickUrl = (origin: string, code: string) => `${origin}/p/${code}`;

/**
 * What a list is called until the agent says otherwise: the places and the
 * budget, "Suwanee & Johns Creek under $750K".
 */
export function defaultTitle(
  filters: Pick<FinderFilters, 'where' | 'price'> & Partial<Pick<FinderFilters, 'budget'>>,
): string {
  const where =
    filters.where.length === 0
      ? 'Communities'
      : filters.where.length <= 2
        ? filters.where.map(whereLabel).join(' & ')
        : whereWords(filters.where);
  const budget = listPriceWords(filters);
  if (!budget) return where;
  return budget.startsWith('$') ? `${where}, ${budget}` : `${where} ${budget}`;
}

/** A third of an acre was offered until phase1653, and lists hold it. */
const LOT_WORDS: readonly { value: number; label: string }[] = [
  ...LOT_MIN_OPTIONS,
  { value: 0.33, label: '1/3 acre' },
];

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The conditions under a list's title: "Houses · $500K – $900K · 4+ bedrooms ·
 * Great schools or better". Not what the community shares (pool, gated…):
 * lists already sent hold those and have never said them.
 */
export function criteriaWords(filters: Partial<FinderFilters> | null): string[] {
  const words: string[] = [];
  const kinds = filters?.kinds ?? [];
  if (kinds.length > 0) words.push(kinds.map((k) => KIND_WORDS[k]).join(' or '));
  const budget = listPriceWords(filters ?? {});
  if (budget) words.push(capital(budget));
  if (filters?.bedsMin != null) words.push(`${filters.bedsMin}+ bedrooms`);
  if (filters?.bathsMin != null) words.push(`${filters.bathsMin}+ bathrooms`);
  if (filters?.sqftMin != null) words.push(`${filters.sqftMin.toLocaleString('en-US')}+ sq ft`);
  const lot = LOT_WORDS.find((o) => o.value === filters?.lotMin);
  if (lot) words.push(`${lot.label} lots or larger`);
  if (filters?.builtSince != null) words.push(`Built since ${filters.builtSince}`);
  const traits: readonly string[] = [
    ...(filters?.features ?? []),
    ...(filters?.traits ?? []),
    ...(filters?.newHomes ? ['new'] : []),
  ];
  for (const t of TRAIT_OPTIONS) if (traits.includes(t.value)) words.push(t.label);
  if (filters?.duesMax != null) words.push(`HOA at most $${filters.duesMax} a month`);
  for (const d of filters?.districts ?? []) words.push(districtLabel(d));
  const grade = typeof filters?.grade === 'number' ? gradeWord(filters.grade) : null;
  if (grade) words.push(`${grade} schools or better`);
  if (typeof filters?.minutes === 'number')
    words.push(`${filters.minutes} min or less to a highway`);
  if (filters?.commute?.max != null)
    words.push(
      `${filters.commute.max} min or less to ${WORK_LABEL[filters.commute.to]} at rush hour`,
    );
  return words;
}

/**
 * A list as its client sees it in the app (phase912): who sent it, its title,
 * a few covers and how many of its communities they hearted. Newest first; a
 * list whose agent is gone is left out.
 */
export type BuyerPick = {
  code: string;
  url: string;
  title: string;
  /** `id` since phase1148: the app puts an agent's lists on the row of its messages with them. */
  agent: { id: string; name: string; photoUrl: string | null; brokerage: string | null };
  communities: number;
  /** Cities picked for their own film (phase916). */
  cities: number;
  liked: number;
  covers: string[];
  /** Those of `covers` whose place they liked (phase1643). */
  likedCovers: string[];
  sentAt: string;
};

export function buyerPicks(
  rows: readonly {
    id: string;
    code: string;
    title: string;
    agent_id: string;
    community_ids: readonly string[];
    city_ids: readonly string[];
    sent_at: string;
  }[],
  agents: ReadonlyMap<string, BuyerPick['agent']>,
  reactions: readonly { pick_id: string; community_id: string; verdict: string | null }[],
  covers: ReadonlyMap<string, string>,
  origin: string,
): BuyerPick[] {
  return rows
    .flatMap((row): BuyerPick[] => {
      const agent = agents.get(row.agent_id);
      if (!agent) return [];
      const places = [...row.city_ids, ...row.community_ids];
      const liked = places.filter((id) =>
        reactions.some(
          (r) => r.pick_id === row.id && r.verdict === 'like' && r.community_id === id,
        ),
      );
      const shown = places.filter((id) => covers.has(id)).slice(0, 4);
      const coversOf = (ids: readonly string[]) => ids.flatMap((id) => covers.get(id) ?? []);
      return [
        {
          code: row.code,
          url: pickUrl(origin, row.code),
          title: row.title,
          agent,
          communities: row.community_ids.length,
          cities: row.city_ids.length,
          liked: liked.length,
          covers: coversOf(shown),
          likedCovers: coversOf(shown.filter((id) => liked.includes(id))),
          sentAt: row.sent_at,
        },
      ];
    })
    .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));
}
