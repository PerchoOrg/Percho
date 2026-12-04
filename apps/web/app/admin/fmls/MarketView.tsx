'use client';

/**
 * The Market tab of `/admin/fmls`: one row of filters over everything under
 * it — the figures, the monthly trend, the split along a chosen dimension,
 * the price distribution and the cities.
 *
 * The cube is summed here, in the browser, on every change (`sliceCube`, a
 * single pass over ~170,000 cells). Picking a row of the split or a city on
 * the map sets the matching filter; picking it again clears it.
 */

import {
  type Agg,
  CONDITIONS,
  type Dimension,
  type Filters,
  HOME_TYPES,
  PRICE_BANDS,
  PRICE_EDGES_K,
  averageDays,
  decodeCube,
  medianPrice,
  saleToList,
  sliceCube,
} from '@/lib/fmls-stats/cube';
import type { FmlsStats } from '@/lib/zod/fmls-stats';
import { useMemo, useState } from 'react';
import { type BreakdownItem, BreakdownRows, CityMap, PriceHistogram, TrendChart } from './charts';
import { money, percent, whole } from './format';

const NO_FILTERS: Filters = { months: 12, county: -1, place: -1, type: -1, isNew: -1, band: 0 };
const SPANS = [
  { months: 12, label: 'Last 12 months' },
  { months: 24, label: 'Last 24 months' },
  { months: 60, label: 'All 5 years' },
];
const DIMENSIONS: { key: Dimension; label: string }[] = [
  { key: 'county', label: 'county' },
  { key: 'place', label: 'city' },
  { key: 'band', label: 'price' },
  { key: 'type', label: 'home type' },
  { key: 'isNew', label: 'new / resale' },
];
/** A city or county needs this many sales before its median or ratio is ranked. */
const MIN_RANKED_SALES = 30;
const SPLIT_ROWS = 15;

type MetricKey = 'sales' | 'median' | 'volume' | 'ratio' | 'days';
const METRICS: Record<
  MetricKey,
  {
    label: string;
    of: (a: Agg) => number | null;
    text: (v: number) => string;
    /** Bars and axes from zero; false for a figure read by its changes. */
    zeroBased: boolean;
    /** Sales a month must have for the figure to be drawn. */
    minSales: number;
  }
> = {
  sales: { label: 'Sales', of: (a) => a.sales, text: whole, zeroBased: true, minSales: 0 },
  median: { label: 'Median price', of: medianPrice, text: money, zeroBased: false, minSales: 5 },
  volume: {
    label: 'Volume',
    of: (a) => a.volumeK * 1000,
    text: money,
    zeroBased: true,
    minSales: 0,
  },
  ratio: {
    label: 'Sale ÷ list price',
    of: saleToList,
    text: (v) => percent(v, 1),
    zeroBased: false,
    minSales: 5,
  },
  days: {
    label: 'Days on market',
    of: averageDays,
    text: (v) => `${Math.round(v)} days`,
    zeroBased: true,
    minSales: 5,
  },
};

function figures(a: Agg): [string, string][] {
  return (Object.keys(METRICS) as MetricKey[]).map((k) => {
    const v = METRICS[k].of(a);
    return [METRICS[k].label, v === null ? '—' : METRICS[k].text(v)];
  });
}

const selectClass = 'rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm';

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <div className="text-ink2 text-xs">{label}</div>
      <div className="mt-1 font-semibold text-2xl tabular-nums leading-tight tracking-tight">
        {value}
      </div>
      <div className="mt-0.5 min-h-4 text-muted text-xs">{sub}</div>
    </div>
  );
}

function Card({
  title,
  note,
  children,
}: { title: React.ReactNode; note?: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <h2 className="flex flex-wrap items-center gap-2 font-semibold text-[13px]">{title}</h2>
      {note ? <p className="mt-0.5 mb-3 text-muted text-xs">{note}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

export function MarketView({ stats }: { stats: FmlsStats }) {
  const cube = useMemo(() => decodeCube(stats), [stats]);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [metricKey, setMetricKey] = useState<MetricKey>('sales');
  const [dimension, setDimension] = useState<Dimension>('county');
  const slice = useMemo(() => sliceCube(cube, filters), [cube, filters]);
  const metric = METRICS[metricKey];

  const placeLabel = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of stats.places) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
    return (i: number) => {
      const p = stats.places[i];
      if (!p) return '';
      const county = stats.counties[p.county] ?? '';
      if (!p.name) return `Rest of ${county}`;
      return (seen.get(p.name) ?? 0) > 1 ? `${p.name} (${county})` : p.name;
    };
  }, [stats]);
  const placeOptions = useMemo(
    () =>
      stats.places
        .map((p, i) => ({ i, p }))
        .filter(({ p }) => (filters.county < 0 ? p.name !== '' : p.county === filters.county))
        .map(({ i }) => ({ i, label: placeLabel(i) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [stats, filters.county, placeLabel],
  );

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const pick: Record<Dimension, (key: number) => void> = {
    county: (k) => set({ county: filters.county === k ? -1 : k, place: -1 }),
    place: (k) =>
      set(
        filters.place === k
          ? { place: -1 }
          : { place: k, county: stats.places[k]?.county ?? filters.county },
      ),
    band: (k) => set({ band: filters.band === k ? 0 : k }),
    type: (k) => set({ type: filters.type === k ? -1 : k }),
    isNew: (k) => set({ isNew: filters.isNew === k ? -1 : k }),
  };

  const { current, previous } = slice;
  const versus = `vs the ${filters.months} months before`;
  const change = (now: number | null, then: number | null | undefined) =>
    now === null || !then
      ? ''
      : `${now >= then ? '▲' : '▼'} ${percent(Math.abs(now / then - 1), 1)} ${versus}`;
  const shift = (
    now: number | null,
    then: number | null | undefined,
    text: (d: number) => string,
  ) =>
    now === null || then === null || then === undefined
      ? ''
      : `${now >= then ? '▲' : '▼'} ${text(Math.abs(now - then))} ${versus}`;
  const supply = slice.lastYearSales > 0 ? slice.active / (slice.lastYearSales / 12) : null;

  const selected: Record<Dimension, number> = {
    county: filters.county,
    place: filters.place,
    band: filters.band || -1,
    type: filters.type,
    isNew: filters.isNew,
  };
  const dimensionLabel: Record<Dimension, (k: number) => string> = {
    county: (k) => stats.counties[k] ?? '',
    place: placeLabel,
    band: (k) => PRICE_BANDS[k]?.label ?? '',
    type: (k) => HOME_TYPES[k] ?? '',
    isNew: (k) => CONDITIONS[k] ?? '',
  };
  const ranked = dimension === 'county' || dimension === 'place';
  const restOf = (k: number) =>
    dimension === 'county' ? k === stats.counties.length - 1 : !stats.places[k]?.name;
  let split: BreakdownItem[] = [...slice.by[dimension]]
    .map(([key, agg]) => ({ key, agg, value: metric.of(agg) }))
    .filter(
      (d): d is { key: number; agg: Agg; value: number } =>
        d.value !== null &&
        d.agg.sales > 0 &&
        (!ranked ||
          d.key === selected[dimension] ||
          (!restOf(d.key) && (metric.minSales === 0 || d.agg.sales >= MIN_RANKED_SALES))),
    )
    .map((d) => ({
      key: d.key,
      label: dimensionLabel[dimension](d.key),
      value: d.value,
      text: metric.text(d.value),
      selected: d.key === selected[dimension],
      detail: figures(d.agg),
    }));
  split = ranked
    ? split.sort((a, b) => b.value - a.value).slice(0, SPLIT_ROWS)
    : split.sort((a, b) => a.key - b.key);

  const filtered = (Object.keys(NO_FILTERS) as (keyof Filters)[]).some(
    (k) => k !== 'months' && filters[k] !== NO_FILTERS[k],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Period"
          className={selectClass}
          value={filters.months}
          onChange={(e) => set({ months: Number(e.target.value) })}
        >
          {SPANS.map((s) => (
            <option key={s.months} value={s.months}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          aria-label="County"
          className={selectClass}
          value={filters.county}
          onChange={(e) => set({ county: Number(e.target.value), place: -1 })}
        >
          <option value={-1}>All counties</option>
          {stats.counties.map((c, i) => (
            <option key={c} value={i}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="City"
          className={`${selectClass} max-w-[14rem]`}
          value={filters.place}
          onChange={(e) => {
            const place = Number(e.target.value);
            set(
              place < 0
                ? { place }
                : { place, county: stats.places[place]?.county ?? filters.county },
            );
          }}
        >
          <option value={-1}>All cities</option>
          {placeOptions.map((o) => (
            <option key={o.i} value={o.i}>
              {o.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Home type"
          className={selectClass}
          value={filters.type}
          onChange={(e) => set({ type: Number(e.target.value) })}
        >
          <option value={-1}>All home types</option>
          {HOME_TYPES.map((t, i) => (
            <option key={t} value={i}>
              {t}
            </option>
          ))}
        </select>
        <select
          aria-label="New or resale"
          className={selectClass}
          value={filters.isNew}
          onChange={(e) => set({ isNew: Number(e.target.value) })}
        >
          <option value={-1}>New and resale</option>
          {CONDITIONS.map((c, i) => (
            <option key={c} value={i}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Price"
          className={selectClass}
          value={filters.band}
          onChange={(e) => set({ band: Number(e.target.value) })}
        >
          {PRICE_BANDS.map((b, i) => (
            <option key={b.label} value={i}>
              {b.label}
            </option>
          ))}
        </select>
        {filtered && (
          <button
            type="button"
            className="px-1 text-[#0E4534] text-sm underline underline-offset-2"
            onClick={() => setFilters({ ...NO_FILTERS, months: filters.months })}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile
          label="Sales"
          value={whole(current.sales)}
          sub={change(current.sales, previous?.sales)}
        />
        <Tile
          label="Volume"
          value={money(current.volumeK * 1000)}
          sub={change(current.volumeK, previous?.volumeK)}
        />
        <Tile
          label="Median price"
          value={money(medianPrice(current))}
          sub={change(medianPrice(current), previous && medianPrice(previous))}
        />
        <Tile
          label="Sale ÷ list price"
          value={percent(saleToList(current), 1)}
          sub={shift(
            saleToList(current),
            previous && saleToList(previous),
            (d) => `${(d * 100).toFixed(1)} pts`,
          )}
        />
        <Tile
          label="Days on market"
          value={averageDays(current) === null ? '—' : `${Math.round(averageDays(current) ?? 0)}`}
          sub={shift(
            averageDays(current),
            previous && averageDays(previous),
            (d) => `${Math.round(d)} days`,
          )}
        />
        <Tile
          label="For sale now"
          value={whole(slice.active)}
          sub={
            supply === null ? '' : `${supply.toFixed(1)} months of supply at the last year's pace`
          }
        />
      </div>

      <Card
        title={
          <>
            <select
              aria-label="Figure"
              className="rounded-md border border-line bg-surface px-2 py-1 font-semibold text-[13px]"
              value={metricKey}
              onChange={(e) => setMetricKey(e.target.value as MetricKey)}
            >
              {(Object.keys(METRICS) as MetricKey[]).map((k) => (
                <option key={k} value={k}>
                  {METRICS[k].label}
                </option>
              ))}
            </select>
            by month
          </>
        }
        note={`The shaded span is what the figures above cover.${
          metric.minSales ? ` A month with fewer than ${metric.minSales} sales is left blank.` : ''
        } The last month or two run low until late closings are entered.`}
      >
        <TrendChart
          title={`${metric.label} by month`}
          months={stats.months}
          values={slice.byMonth.map((a) =>
            a.sales >= Math.max(1, metric.minSales) ? metric.of(a) : null,
          )}
          format={metric.text}
          zeroBased={metric.zeroBased}
          windowMonths={filters.months}
          detail={(i) => {
            const a = slice.byMonth[i];
            return a ? figures(a) : [];
          }}
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title={
            <>
              {metric.label} by
              <select
                aria-label="Split by"
                className="rounded-md border border-line bg-surface px-2 py-1 font-semibold text-[13px]"
                value={dimension}
                onChange={(e) => setDimension(e.target.value as Dimension)}
              >
                {DIMENSIONS.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </select>
            </>
          }
          note={`Click a name to filter by it.${
            ranked
              ? ` Top ${SPLIT_ROWS}${metric.minSales ? `, among those with ${MIN_RANKED_SALES}+ sales` : ''}.`
              : ''
          }`}
        >
          <BreakdownRows items={split} zeroBased={metric.zeroBased} onPick={pick[dimension]} />
        </Card>
        <Card title="Sale prices" note="Sales in each $50K step.">
          <PriceHistogram
            hist={current.hist}
            edgesK={PRICE_EDGES_K}
            total={current.sales}
            median={medianPrice(current)}
          />
        </Card>
      </div>

      <Card
        title="Where"
        note="Cities at their positions; a larger circle is more sales. Click one to filter by it."
      >
        <CityMap
          points={stats.places.flatMap((p, i) => {
            if (p.lat === undefined || p.lng === undefined) return [];
            const agg = slice.by.place.get(i);
            return [
              {
                key: i,
                name: placeLabel(i),
                lat: p.lat,
                lng: p.lng,
                sales: agg?.sales ?? 0,
                selected: filters.place === i,
                detail: agg ? figures(agg) : [],
              },
            ];
          })}
          onPick={pick.place}
        />
      </Card>
    </div>
  );
}
