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
  PRICE_BANDS,
  type PriceBand,
  whereWords,
} from '@percho/shared/finder';
import { SCHOOL_GRADES } from '@percho/shared/glance';
import { budgetWords } from '@percho/shared/picks';
import { type BriefHome, homeFitsBrief } from '../buyer-briefs/page';

export { budgetWords };

/** Inside one of the chosen price bands; any price when none is chosen. */
export function inBudget(price: number | null, bands: readonly PriceBand[]): boolean {
  if (bands.length === 0) return true;
  if (price === null) return false;
  return PRICE_BANDS.some((b) => bands.includes(b.value) && price >= b.from && price < b.to);
}

/**
 * The homes a list shows and follows: those that fit its buyer's brief when it
 * holds one (phase1063), else those in its price bands.
 */
export function fitsList(
  home: BriefHome,
  list: { bands: readonly PriceBand[]; brief: PickBrief | null },
): boolean {
  return list.brief ? homeFitsBrief(home, list.brief) : inBudget(home.price, list.bands);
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
export function defaultTitle(filters: Pick<FinderFilters, 'where' | 'price'>): string {
  const where =
    filters.where.length === 0
      ? 'Communities'
      : filters.where.length <= 2
        ? filters.where.join(' & ')
        : whereWords(filters.where);
  const budget = budgetWords(filters.price);
  if (!budget) return where;
  return budget.startsWith('$') ? `${where}, ${budget}` : `${where} ${budget}`;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The conditions under a list's title: "Houses · Under $750K · Schools A− or better". */
export function criteriaWords(filters: Partial<FinderFilters> | null): string[] {
  const words: string[] = [];
  const kinds = filters?.kinds ?? [];
  if (kinds.length > 0) words.push(kinds.map((k) => KIND_WORDS[k]).join(' or '));
  const budget = budgetWords(filters?.price ?? []);
  if (budget) words.push(capital(budget));
  const grade = filters?.grade;
  if (typeof grade === 'number' && SCHOOL_GRADES[grade]) {
    words.push(`Schools ${SCHOOL_GRADES[grade]} or better`);
  }
  if (typeof filters?.minutes === 'number')
    words.push(`${filters.minutes} min or less to a highway`);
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
  agent: { name: string; photoUrl: string | null; brokerage: string | null };
  communities: number;
  /** Cities picked for their own film (phase916). */
  cities: number;
  liked: number;
  covers: string[];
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
      const liked = reactions.filter(
        (r) => r.pick_id === row.id && r.verdict === 'like' && places.includes(r.community_id),
      ).length;
      return [
        {
          code: row.code,
          url: pickUrl(origin, row.code),
          title: row.title,
          agent,
          communities: row.community_ids.length,
          cities: row.city_ids.length,
          liked,
          covers: places.flatMap((id) => covers.get(id) ?? []).slice(0, 3),
          sentAt: row.sent_at,
        },
      ];
    })
    .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));
}
