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
import {
  type FinderFilters,
  KIND_WORDS,
  PRICE_BANDS,
  type PriceBand,
  whereWords,
} from '@percho/shared/finder';
import { SCHOOL_GRADES } from '@percho/shared/glance';

/** Inside one of the chosen price bands; any price when none is chosen. */
export function inBudget(price: number | null, bands: readonly PriceBand[]): boolean {
  if (bands.length === 0) return true;
  if (price === null) return false;
  return PRICE_BANDS.some((b) => bands.includes(b.value) && price >= b.from && price < b.to);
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

/** "under $750K", "$500K – $1M", "over $1.5M"; null when no band is chosen. */
export function budgetWords(price: readonly PriceBand[]): string | null {
  const bands = PRICE_BANDS.filter((b) => price.includes(b.value));
  const first = bands[0];
  const last = bands[bands.length - 1];
  if (!first || !last) return null;
  if (first.from === 0 && Number.isFinite(last.to)) return `under ${money(last.to)}`;
  if (!Number.isFinite(last.to)) return `over ${money(first.from)}`;
  return `${money(first.from)} – ${money(last.to)}`;
}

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
  if (!budget) return `${where} for you`;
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

function money(value: number): string {
  return value >= 1_000_000
    ? `$${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`
    : `$${Math.round(value / 1000)}K`;
}
