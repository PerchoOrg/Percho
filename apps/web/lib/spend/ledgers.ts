/**
 * The Mac's three spend ledgers added up per Eastern day (phase1038), for
 * `spend_daily` and the Dashboard's Spend card. Owner 2026-12-13: 「全做」 —
 * the Dashboard showed only Seedance while Gemini and Google Maps had billed
 * $354 in three days.
 *
 * Each ledger is JSONL, one line per call:
 *   anthropic  `lib/ai/claude.ts`          {at, label, model, ok, cost}
 *   gemini     `lib/ai/gemini.ts`          {at, label, model, ok, cost?}
 *   places     `lib/poi/google-places.ts`  {at, method, step, place}
 * Places lines carry no price; `MAPS_PRICE` gives one per method.
 *
 * Pure: text in, rows out. `scripts/admin/mac-report.ts` reads the files.
 */
import { GEMINI_PRICE, MAPS_PRICE } from '@/lib/ai/prices';
import { dayKey } from '@/lib/usage/summary';

export type SpendProvider = 'gemini' | 'claude' | 'google-maps';

export interface SpendRow {
  /** Eastern day, `2026-12-13`. */
  day: string;
  provider: SpendProvider;
  /** `step · model` for the AI ledgers, `method · step` for Maps. */
  item: string;
  calls: number;
  failed: number;
  /** Calls with no list price known — counted, not costed. */
  unpriced: number;
  usd: number;
}

const ITEM_MAX = 120;

function parse(line: string): Record<string, unknown> | null {
  if (!line.trim()) return null;
  try {
    const v: unknown = JSON.parse(line);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    // A half-written line: the file is appended while it is read.
    return null;
  }
}

const text = (v: unknown, or: string) => (typeof v === 'string' && v ? v : or);
const tokens = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * A Gemini line written before its model had a price here carries tokens and
 * no cost: priced now from the tokens, as `geminiCost` would have.
 */
function fromTokens(e: Record<string, unknown>): number | null {
  const price = GEMINI_PRICE[text(e.model, '')];
  if (!price || e.ok !== true) return null;
  return (tokens(e.input) * price[0] + (tokens(e.output) + tokens(e.thinking)) * price[1]) / 1e6;
}

/** Rows for every day on or after `since` (Eastern, `YYYY-MM-DD`). */
export function spendRows(
  ledgers: { claude: string; gemini: string; places: string },
  since: string,
): SpendRow[] {
  const rows = new Map<string, SpendRow>();
  const add = (
    at: unknown,
    provider: SpendProvider,
    item: string,
    ok: boolean,
    usd: number | null,
  ) => {
    if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return;
    const day = dayKey(at);
    if (day < since) return;
    const name = item.slice(0, ITEM_MAX);
    const key = `${day}|${provider}|${name}`;
    const r = rows.get(key) ?? {
      day,
      provider,
      item: name,
      calls: 0,
      failed: 0,
      unpriced: 0,
      usd: 0,
    };
    r.calls += 1;
    if (!ok) r.failed += 1;
    if (usd === null) r.unpriced += 1;
    else r.usd += usd;
    rows.set(key, r);
  };

  for (const [provider, body] of [
    ['claude', ledgers.claude],
    ['gemini', ledgers.gemini],
  ] as const) {
    for (const line of body.split('\n')) {
      const e = parse(line);
      if (!e) continue;
      const ok = e.ok === true;
      const cost =
        typeof e.cost === 'number' && Number.isFinite(e.cost)
          ? e.cost
          : provider === 'gemini'
            ? fromTokens(e)
            : null;
      // A failed call with no cost billed nothing; it is not "unpriced".
      add(
        e.at,
        provider,
        `${text(e.label, '?').split(' ')[0]} · ${text(e.model, '?')}`,
        ok,
        cost ?? (ok ? null : 0),
      );
    }
  }
  for (const line of ledgers.places.split('\n')) {
    const e = parse(line);
    if (!e) continue;
    const method = text(e.method, '?');
    const price = MAPS_PRICE[method];
    add(
      e.at,
      'google-maps',
      `${method} · ${text(e.step, 'no step')}`,
      true,
      price === undefined ? null : price / 1000,
    );
  }

  return [...rows.values()].map((r) => ({ ...r, usd: Number(r.usd.toFixed(4)) }));
}
