import { dayKey, shiftDay } from '@/lib/usage/summary';
/**
 * Google's own figure for what Percho spent (phase1041 — owner 2026-12-13,
 * 「我需要dashboard看所有的ai花费 google这两天账单都300多了」). The Mac's
 * ledgers miss grounded-search fees, text to speech and every call made off
 * the Mac; the bill does not.
 *
 * Three budgets publish their spend so far this month to Pub/Sub
 * (`20261213230000_cloud_costs.sql` says which); the Mac pulls the messages
 * (`parsePulled`) into `cloud_costs`, and the Dashboard turns the running
 * totals into days (`cloudByDay`). Pure: no clock, no gcloud.
 */
import { z } from 'zod';

export type CloudBudget = 'gemini-api' | 'google-maps' | 'all-google';

/** The budgets made for this, by id (billing account 01C53B-C9A9E8-79E6D1). */
export const BUDGETS: Record<string, CloudBudget> = {
  '7639f9c6-ef65-4242-81cd-479fde663fbd': 'gemini-api',
  'fb612b76-8daf-4a45-9c8c-6a730d2f89df': 'google-maps',
  '9f825354-dc74-4745-b246-8f499f337a09': 'all-google',
};

export const BILLING_PROJECT = 'gen-lang-client-0182399978';
export const BILLING_SUBSCRIPTION = 'percho-billing-costs-mac';

export interface CloudCostRow {
  budget: CloudBudget;
  cost_mtd: number;
  currency: string;
  period_start: string;
  published_at: string;
}

/** One message as `gcloud pubsub subscriptions pull --format=json` prints it. */
const pulledSchema = z.array(
  z.object({
    ackId: z.string(),
    message: z.object({
      data: z.string().optional(),
      attributes: z.record(z.string()).optional(),
      publishTime: z.string(),
    }),
  }),
);

/** The budget notification itself (Cloud Billing's schema 1.0). */
const noticeSchema = z.object({
  costAmount: z.number(),
  costIntervalStart: z.string(),
  currencyCode: z.string().default('USD'),
});

/**
 * Rows to write and every ack id — a message that is not ours or does not
 * parse is acknowledged too, or it would come back forever.
 */
export function parsePulled(json: unknown): { ackIds: string[]; rows: CloudCostRow[] } {
  const pulled = pulledSchema.safeParse(json);
  if (!pulled.success) return { ackIds: [], rows: [] };
  const rows: CloudCostRow[] = [];
  for (const p of pulled.data) {
    const budget = BUDGETS[p.message.attributes?.budgetId ?? ''];
    if (!budget || !p.message.data) continue;
    let body: unknown;
    try {
      body = JSON.parse(Buffer.from(p.message.data, 'base64').toString('utf8'));
    } catch {
      continue;
    }
    const notice = noticeSchema.safeParse(body);
    if (!notice.success) continue;
    rows.push({
      budget,
      cost_mtd: notice.data.costAmount,
      currency: notice.data.currencyCode,
      // `2026-12-01T08:00:00Z`: midnight Pacific, Google's billing day.
      period_start: notice.data.costIntervalStart.slice(0, 10),
      published_at: p.message.publishTime,
    });
  }
  return { ackIds: pulled.data.map((p) => p.ackId), rows };
}

export interface CloudDay {
  day: string;
  /** Null for a day before the first figure, or with none since. */
  gemini: number | null;
  maps: number | null;
  /** Everything else Google billed: the account's total less the two. */
  other: number | null;
}

/**
 * What each budget's running total grew by on each Eastern day: its last
 * figure by the end of the day less its last figure by the end of the day
 * before. A new month starts its total over, so its first figure is the
 * day's own. A day with no earlier figure to compare with is unknown —
 * the month-to-date total still holds it.
 */
export function cloudByDay(rows: readonly CloudCostRow[], days: readonly string[]): CloudDay[] {
  const series = (budget: CloudBudget) =>
    rows
      .filter((r) => r.budget === budget)
      .sort((a, b) => a.published_at.localeCompare(b.published_at));
  const lastBy = (list: CloudCostRow[], day: string) => {
    let last: CloudCostRow | undefined;
    for (const r of list) if (dayKey(r.published_at) <= day) last = r;
    return last;
  };
  const grew = (list: CloudCostRow[], day: string): number | null => {
    const end = lastBy(list, day);
    if (!end || dayKey(end.published_at) !== day) {
      // Nothing published that day: nothing known to have grown, unless an
      // earlier figure exists, in which case it grew by nothing we saw.
      return end ? 0 : null;
    }
    const before = lastBy(list, shiftDay(day, -1));
    if (!before) return null;
    if (before.period_start !== end.period_start) return end.cost_mtd;
    return Math.max(0, end.cost_mtd - before.cost_mtd);
  };
  const gemini = series('gemini-api');
  const maps = series('google-maps');
  const all = series('all-google');
  return days.map((day) => {
    const g = grew(gemini, day);
    const m = grew(maps, day);
    const a = grew(all, day);
    return {
      day,
      gemini: g,
      maps: m,
      other: a === null || g === null || m === null ? null : Math.max(0, a - g - m),
    };
  });
}

/** Each budget's latest total in the newest month seen; null before any. */
export function monthToDate(rows: readonly CloudCostRow[]): {
  period: string;
  at: string;
  gemini: number;
  maps: number;
  all: number;
} | null {
  if (rows.length === 0) return null;
  const period = rows.reduce((p, r) => (r.period_start > p ? r.period_start : p), '');
  const latest = (budget: CloudBudget) =>
    rows
      .filter((r) => r.budget === budget && r.period_start === period)
      .sort((a, b) => b.published_at.localeCompare(a.published_at))[0];
  const g = latest('gemini-api');
  const m = latest('google-maps');
  const a = latest('all-google');
  const at = [g, m, a].reduce((t, r) => (r && r.published_at > t ? r.published_at : t), '');
  const gemini = g?.cost_mtd ?? 0;
  const maps = m?.cost_mtd ?? 0;
  // The account's total holds both projects; until its own budget has
  // published (or when it lags theirs), it is at least their sum.
  return { period, at, gemini, maps, all: Math.max(a?.cost_mtd ?? 0, gemini + maps) };
}
