'use client';

/**
 * The two rankings of `/admin/fmls`: communities by the commission written in
 * them each year, and listing offices by closings. Both are computed when the
 * file is built (`lib/fmls-stats/build.ts`); here they are only filtered,
 * searched and sorted.
 */

import { normalizeSubdivision } from '@/lib/fmls-stats/build';
import type { StatsCommunity, StatsOffice } from '@/lib/zod/fmls-stats';
import { useMemo, useState } from 'react';
import { type AdminColumn, AdminTable } from '../_components/AdminTable';
import { SERIES_COLORS } from '../dashboard/chart-colors';
import { Spark } from './charts';
import { money, percent, whole } from './format';

const selectClass = 'rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm';

const KINDS: Record<StatsCommunity['kind'], { label: string; color: string }> = {
  amenity: { label: 'Amenity community', color: SERIES_COLORS[0] },
  new: { label: 'Selling new homes', color: SERIES_COLORS[1] },
  plain: { label: 'No amenities', color: SERIES_COLORS[2] },
};

const perchoState = (c: StatsCommunity) =>
  c.filmed ? 'Has a film' : c.inPercho ? 'In Percho' : 'Not in Percho';

const COMMUNITY_COLUMNS: AdminColumn<StatsCommunity>[] = [
  { key: 'rank', header: '#', render: (c) => c.rank, sortValue: (c) => c.rank },
  {
    key: 'name',
    header: 'Community',
    render: (c) => (
      <>
        <div className="font-semibold">{c.name}</div>
        <div className="text-ink2 text-xs">
          {c.city} · {c.county}
        </div>
      </>
    ),
    sortValue: (c) => c.name,
  },
  {
    key: 'kind',
    header: 'Kind',
    render: (c) => (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-ink2">
        <span className="h-2 w-2 rounded-full" style={{ background: KINDS[c.kind].color }} />
        {KINDS[c.kind].label}
      </span>
    ),
    sortValue: (c) => c.kind,
  },
  {
    key: 'perYear',
    header: 'Sales / yr',
    align: 'right',
    render: (c) => c.perYear.toFixed(1),
    sortValue: (c) => c.perYear,
  },
  {
    key: 'median',
    header: 'Median price',
    align: 'right',
    render: (c) => money(c.medianPrice),
    sortValue: (c) => c.medianPrice,
  },
  {
    key: 'pool',
    header: 'Commission / yr',
    align: 'right',
    render: (c) => money(c.pool),
    sortValue: (c) => c.pool,
  },
  { key: 'trend', header: '5 years', align: 'right', render: (c) => <Spark values={c.sales} /> },
  {
    key: 'newShare',
    header: 'New',
    align: 'right',
    render: (c) => (c.newShare ? percent(c.newShare) : '—'),
    sortValue: (c) => c.newShare,
  },
  {
    key: 'active',
    header: 'For sale',
    align: 'right',
    render: (c) => c.active,
    sortValue: (c) => c.active,
  },
  {
    key: 'topAgent',
    header: 'Top agent',
    align: 'right',
    render: (c) => percent(c.topAgentShare),
    sortValue: (c) => c.topAgentShare,
  },
  {
    key: 'percho',
    header: 'Percho',
    render: (c) => (
      <span className={c.filmed ? 'whitespace-nowrap font-medium' : 'whitespace-nowrap text-ink2'}>
        {perchoState(c)}
      </span>
    ),
    sortValue: (c) => (c.filmed ? 2 : c.inPercho ? 1 : 0),
  },
];

export function CommunityTable({
  communities,
  targetKeys,
}: {
  communities: StatsCommunity[];
  /** `<normalised name>|<county>` of each phase-one film target. */
  targetKeys: Set<string>;
}) {
  const isTarget = useMemo(() => {
    const ranks = new Set(
      communities
        .filter((c) => targetKeys.has(`${normalizeSubdivision(c.name)}|${c.county}`))
        .map((c) => c.rank),
    );
    return (c: StatsCommunity) => ranks.has(c.rank);
  }, [communities, targetKeys]);
  const columns = useMemo(
    () =>
      COMMUNITY_COLUMNS.map((col) =>
        col.key === 'name'
          ? {
              ...col,
              render: (c: StatsCommunity) => (
                <>
                  <div className="font-semibold">
                    {c.name}
                    {isTarget(c) && (
                      <span className="ml-2 rounded bg-[#0E4534] px-1.5 py-0.5 font-medium text-[10px] text-white">
                        Phase 1
                      </span>
                    )}
                  </div>
                  <div className="text-ink2 text-xs">
                    {c.city} · {c.county}
                  </div>
                </>
              ),
            }
          : col,
      ),
    [isTarget],
  );
  const [phase, setPhase] = useState('');
  const [kind, setKind] = useState('');
  const [county, setCounty] = useState('');
  const [percho, setPercho] = useState('');
  const counties = useMemo(
    () => [...new Set(communities.map((c) => c.county))].sort(),
    [communities],
  );
  const rows = useMemo(
    () =>
      communities.filter(
        (c) =>
          (!phase || isTarget(c)) &&
          (!kind || c.kind === kind) &&
          (!county || c.county === county) &&
          (!percho || perchoState(c) === percho),
      ),
    [communities, phase, isTarget, kind, county, percho],
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Target"
          className={selectClass}
          value={phase}
          onChange={(e) => setPhase(e.target.value)}
        >
          <option value="">All communities</option>
          <option value="1">Phase 1 targets</option>
        </select>
        <select
          aria-label="Kind"
          className={selectClass}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">All kinds</option>
          {(Object.keys(KINDS) as StatsCommunity['kind'][]).map((k) => (
            <option key={k} value={k}>
              {KINDS[k].label}
            </option>
          ))}
        </select>
        <select
          aria-label="County"
          className={selectClass}
          value={county}
          onChange={(e) => setCounty(e.target.value)}
        >
          <option value="">All counties</option>
          {counties.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="In Percho"
          className={selectClass}
          value={percho}
          onChange={(e) => setPercho(e.target.value)}
        >
          <option value="">Any Percho state</option>
          <option>Has a film</option>
          <option>In Percho</option>
          <option>Not in Percho</option>
        </select>
        <span className="ml-auto text-ink2 text-xs">
          {whole(rows.length)} communities · {money(rows.reduce((s, c) => s + c.pool, 0))} in
          commission a year
        </span>
      </div>
      <AdminTable
        rows={rows}
        columns={columns}
        searchable={(c) => `${c.name} ${c.city}`}
        rowKey={(c) => String(c.rank)}
        searchPlaceholder="Search a community or city…"
        pageSize={50}
        minWidth={1040}
        emptyMessage="No community matches."
      />
    </div>
  );
}

const latest = (o: StatsOffice) => o.sales.at(-1) ?? 0;
const allYears = (o: StatsOffice) => o.sales.reduce((s, v) => s + v, 0);

const OFFICE_COLUMNS: AdminColumn<StatsOffice>[] = [
  {
    key: 'name',
    header: 'Office',
    render: (o) => <span className="font-semibold">{o.name}</span>,
    sortValue: (o) => o.name,
  },
  { key: 'county', header: 'Mostly in', render: (o) => o.county, sortValue: (o) => o.county },
  {
    key: 'latest',
    header: 'Closings, last 12 mo',
    align: 'right',
    render: (o) => whole(latest(o)),
    sortValue: latest,
  },
  {
    key: 'volume',
    header: 'Volume',
    align: 'right',
    render: (o) => money(o.volume),
    sortValue: (o) => o.volume,
  },
  {
    key: 'average',
    header: 'Average price',
    align: 'right',
    render: (o) => (latest(o) ? money(o.volume / latest(o)) : '—'),
    sortValue: (o) => (latest(o) ? o.volume / latest(o) : null),
  },
  { key: 'trend', header: '5 years', align: 'right', render: (o) => <Spark values={o.sales} /> },
  {
    key: 'allYears',
    header: '5-year closings',
    align: 'right',
    render: (o) => whole(allYears(o)),
    sortValue: allYears,
  },
  {
    key: 'newShare',
    header: 'New',
    align: 'right',
    render: (o) => percent(o.newShare),
    sortValue: (o) => o.newShare,
  },
];

export function OfficeTable({ offices }: { offices: StatsOffice[] }) {
  const [focus, setFocus] = useState('');
  const [county, setCounty] = useState('');
  const counties = useMemo(() => [...new Set(offices.map((o) => o.county))].sort(), [offices]);
  const rows = useMemo(
    () =>
      offices.filter(
        (o) =>
          (!focus || (focus === 'new' ? o.newShare >= 0.5 : o.newShare < 0.5)) &&
          (!county || o.county === county),
      ),
    [offices, focus, county],
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Focus"
          className={selectClass}
          value={focus}
          onChange={(e) => setFocus(e.target.value)}
        >
          <option value="">All offices</option>
          <option value="new">Mostly new homes (builder sales offices)</option>
          <option value="resale">Mostly resale</option>
        </select>
        <select
          aria-label="County"
          className={selectClass}
          value={county}
          onChange={(e) => setCounty(e.target.value)}
        >
          <option value="">All counties</option>
          {counties.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <span className="ml-auto text-ink2 text-xs">
          {whole(rows.length)} offices · {whole(rows.reduce((s, o) => s + latest(o), 0))}{' '}
          listing-side closings in the last 12 months
        </span>
      </div>
      <AdminTable
        rows={rows}
        columns={OFFICE_COLUMNS}
        searchable={(o) => o.name}
        rowKey={(o) => o.name}
        searchPlaceholder="Search an office…"
        pageSize={50}
        minWidth={900}
        emptyMessage="No office matches."
      />
    </div>
  );
}
