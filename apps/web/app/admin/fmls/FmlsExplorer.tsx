'use client';

/**
 * `/admin/fmls` in the browser: fetch the built file once, check it is the
 * shape this page was written for, and show it as tabs. The phase-one film
 * targets come from the database, with the page.
 */

import { COMMISSION_RATE } from '@/lib/fmls-stats/cube';
import { fmlsStatsSchema } from '@/lib/zod/fmls-stats';
import type { FmlsStats } from '@/lib/zod/fmls-stats';
import { useEffect, useState } from 'react';
import { MarketView } from './MarketView';
import { monthName, percent, whole } from './format';
import { CommunityTable, OfficeTable } from './tables';
import { type FilmTargetRow, TargetsView } from './targets';

const TABS = [
  { id: 'market', label: 'Market' },
  { id: 'communities', label: 'Communities' },
  { id: 'targets', label: 'Phase 1 targets' },
  { id: 'offices', label: 'Listing offices' },
] as const;
type TabId = (typeof TABS)[number]['id'];

type Load =
  | { state: 'loading' }
  | { state: 'failed'; why: string }
  | { state: 'ready'; stats: FmlsStats };

export function FmlsExplorer({ url, targets }: { url: string; targets: FilmTargetRow[] }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [tab, setTab] = useState<TabId>('market');

  useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`the file answered ${res.status}`);
        return res.json();
      })
      .then((json: unknown) => {
        if (cancelled) return;
        const parsed = fmlsStatsSchema.safeParse(json);
        setLoad(
          parsed.success
            ? { state: 'ready', stats: parsed.data }
            : {
                state: 'failed',
                why: 'the file is not in the shape this page reads — rebuild it with `pnpm --filter @percho/web fmls:stats --apply`',
              },
        );
      })
      .catch((err: unknown) => {
        if (!cancelled)
          setLoad({ state: 'failed', why: err instanceof Error ? err.message : 'unknown error' });
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (load.state === 'loading')
    return <p className="text-ink2 text-sm">Loading the market file…</p>;
  if (load.state === 'failed')
    return <p className="text-ink2 text-sm">The market file did not load: {load.why}.</p>;

  const { stats } = load;
  const targetKeys = new Set(
    targets.filter((t) => t.kind === 'community').map((t) => `${t.fmlsKey}|${t.county}`),
  );
  const built = new Date(stats.builtAt);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="font-semibold text-xl">FMLS market</h1>
        <p className="text-ink2 text-xs">
          {whole(stats.closedCount)} closed residential sales, {monthName(stats.months[0] ?? '')} –{' '}
          {monthName(stats.months.at(-1) ?? '')} · {whole(stats.activeCount)} for sale · read from
          the feed{' '}
          {built.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
          })}{' '}
          · internal: licensed FMLS data, not for sharing
        </p>
      </div>

      <div className="flex gap-1 border-line border-b" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === t.id
                ? 'border-[#0E4534] font-semibold text-[#0E4534]'
                : 'border-transparent text-ink2 hover:text-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'market' && <MarketView stats={stats} />}
      {tab === 'communities' && (
        <CommunityTable communities={stats.communities} targetKeys={targetKeys} />
      )}
      {tab === 'targets' && <TargetsView targets={targets} />}
      {tab === 'offices' && <OfficeTable offices={stats.offices} />}

      <div className="max-w-3xl space-y-1 border-line border-t pt-3 text-muted text-xs">
        <p>
          Counted ahead of time by month, city, home type, new or resale, and price; no single
          listing is in what this page loads. A median is read off $25K price steps, within about 1%
          of the exact figure. A city with fewer than 500 sales in five years is counted under the
          rest of its county and is not on the map.
        </p>
        <p>
          Communities are subdivision names as agents enter them, merged across spellings, ranked by
          yearly sales volume × {percent(COMMISSION_RATE)} (an assumed commission). “Amenity” means
          most listings there name a pool, clubhouse, tennis, golf, pickleball or marina; “selling
          new homes” means 10 or more new-construction closings in the last 12 months and at least a
          quarter of sales. “Top agent” is the busiest listing agent’s share of resale listings over
          three years. Offices are counted on the listing side only.
        </p>
        <p>
          Phase 1 targets are the twenty cities whose communities sell the most, and every community
          in them that sells ten or more homes a year. A city is the mailing city most of a
          community’s sales are filed under. A city’s or district’s own name typed as the
          subdivision, and a name scattered across a county, are left out.
        </p>
      </div>
    </div>
  );
}
