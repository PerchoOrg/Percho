'use client';

/**
 * The chart forms of `/admin/fmls`, drawn by hand like the Dashboard's
 * (`../dashboard/charts.tsx`) — SVG and divs, no chart library in the bundle.
 *
 * Every mark is the one blue; text stays ink. Each chart answers the pointer
 * with the figures behind the mark, and none is the only place a figure can
 * be read: the tiles, the bar values and the tables carry them too.
 */

import { Fragment, useState } from 'react';
import { SERIES_COLORS } from '../dashboard/chart-colors';
import { money, monthName, percent, whole } from './format';

const MARK = SERIES_COLORS[0];

/** The next round figure at or above `v`, so an axis ends on a number worth reading. */
function roundUp(v: number): number {
  if (v <= 0) return 1;
  const unit = 10 ** Math.floor(Math.log10(v));
  return ([1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * unit >= v) ?? 10) * unit;
}

function Tip({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <>
      <div className="font-medium">{title}</div>
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 tabular-nums">
          <span className="opacity-70">{k}</span>
          <span>{v}</span>
        </div>
      ))}
    </>
  );
}

/**
 * One figure a month over the five years. The shaded span is the months the
 * tiles above it add up. A month with too few sales to mean anything is a gap.
 */
export function TrendChart({
  title,
  months,
  values,
  format,
  zeroBased,
  windowMonths,
  detail,
}: {
  title: string;
  months: string[];
  values: (number | null)[];
  format: (v: number) => string;
  /** Counts and sums start at zero; a ratio or a price is read by its changes. */
  zeroBased: boolean;
  windowMonths: number;
  detail: (month: number) => [string, string][];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = months.length;
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0)
    return <p className="py-8 text-muted text-sm">No sales in this selection.</p>;

  const hi = Math.max(...present);
  const lo = Math.min(...present);
  const pad = (hi - lo || hi || 1) * 0.12;
  const bottom = zeroBased ? 0 : lo - pad;
  const top = zeroBased ? roundUp(hi) : hi + pad;
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - ((v - bottom) / (top - bottom || 1)) * 100;

  let d = '';
  let pen = false;
  values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)} `;
    pen = true;
  });
  const area = zeroBased && present.length === n ? `${d}L100,100 L0,100 Z` : null;
  const hovered = hover === null ? null : (values[hover] ?? null);

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex h-56 w-12 shrink-0 flex-col justify-between text-right text-[10px] text-muted tabular-nums">
          <span>{format(top)}</span>
          <span>{format((top + bottom) / 2)}</span>
          <span>{format(bottom)}</span>
        </div>
        <div
          className="relative h-56 min-w-0 flex-1"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - box.left) / Math.max(1, box.width);
            setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
          }}
        >
          <span
            className="absolute inset-y-0 right-0 bg-ink/[0.05]"
            style={{ left: `${x(n - windowMonths)}%` }}
          />
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            role="img"
          >
            <title>{title}</title>
            {[0, 50, 100].map((g) => (
              <line
                key={g}
                x1="0"
                x2="100"
                y1={g}
                y2={g}
                stroke="currentColor"
                className="text-line"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {area && <path d={area} fill={MARK} opacity="0.1" />}
            <path
              d={d}
              fill="none"
              stroke={MARK}
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {hover !== null && (
            <>
              <span
                className="pointer-events-none absolute inset-y-0 w-px bg-ink2/40"
                style={{ left: `${x(hover)}%` }}
              />
              {hovered !== null && (
                <span
                  className="-translate-x-1/2 -translate-y-1/2 pointer-events-none absolute h-2 w-2 rounded-full ring-2 ring-surface"
                  style={{ left: `${x(hover)}%`, top: `${y(hovered)}%`, background: MARK }}
                />
              )}
              <div
                className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg ${
                  x(hover) > 60 ? '-translate-x-full' : ''
                }`}
                style={{ left: `calc(${x(hover)}% + ${x(hover) > 60 ? -8 : 8}px)` }}
              >
                <Tip title={monthName(months[hover] ?? '')} rows={detail(hover)} />
              </div>
            </>
          )}
        </div>
      </div>
      <div className="relative mt-1 ml-14 h-4 text-[10px] text-muted">
        {months.map((m, i) =>
          m.endsWith('-01') ? (
            <span key={m} className="-translate-x-1/2 absolute" style={{ left: `${x(i)}%` }}>
              {m.slice(0, 4)}
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}

/** Columns per $50K below this; one last column holds everything above it. */
const HISTOGRAM_TOP = 1_500_000;
const HISTOGRAM_STEP = 50_000;

/**
 * Sales by price, $50K a column. `hist` is the cube's own bins ($25K to $1M,
 * $50K to $2M, then wider), folded here to even steps so heights compare.
 */
export function PriceHistogram({
  hist,
  edgesK,
  total,
  median,
}: { hist: Uint32Array; edgesK: readonly number[]; total: number; median: number | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const steps = HISTOGRAM_TOP / HISTOGRAM_STEP;
  const columns = Array.from({ length: steps + 1 }, () => 0);
  hist.forEach((count, bin) => {
    const price = (edgesK[bin] ?? 0) * 1000;
    const column = Math.min(steps, Math.floor(price / HISTOGRAM_STEP));
    columns[column] = (columns[column] ?? 0) + count;
  });
  if (total === 0) return <p className="py-8 text-muted text-sm">No sales in this selection.</p>;
  const top = roundUp(Math.max(1, ...columns));
  const label = (i: number) =>
    i === steps
      ? `${money(HISTOGRAM_TOP)} and up`
      : `${money(i * HISTOGRAM_STEP)} – ${money((i + 1) * HISTOGRAM_STEP)}`;

  return (
    <div>
      <div className="flex gap-2">
        <div className="flex h-44 w-10 shrink-0 flex-col justify-between text-right text-[10px] text-muted tabular-nums">
          <span>{whole(top)}</span>
          <span>0</span>
        </div>
        <div
          className="relative flex h-44 min-w-0 flex-1 items-end border-line border-b"
          onMouseLeave={() => setHover(null)}
        >
          {columns.map((count, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: the columns are fixed price steps
              key={i}
              className="relative flex h-full flex-1 items-end px-px"
              onMouseEnter={() => setHover(i)}
            >
              <span
                className="block w-full rounded-t"
                style={{
                  height: `${(count / top) * 100}%`,
                  background: MARK,
                  opacity: hover === null || hover === i ? 1 : 0.55,
                }}
              />
              {hover === i && (
                <div
                  className={`pointer-events-none absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg ${
                    i > steps / 2 ? 'right-0' : 'left-0'
                  }`}
                >
                  <Tip
                    title={label(i)}
                    rows={[
                      ['Sales', whole(count)],
                      ['Share', percent(count / total, 1)],
                    ]}
                  />
                </div>
              )}
            </div>
          ))}
          {median !== null && median < HISTOGRAM_TOP && (
            <span
              className="pointer-events-none absolute inset-y-0 w-px bg-ink"
              style={{ left: `${(median / HISTOGRAM_STEP / (steps + 1)) * 100}%` }}
            >
              <span
                className={`absolute top-0 whitespace-nowrap bg-surface px-1 text-[11px] text-ink ${
                  median > HISTOGRAM_TOP / 2 ? 'right-1' : 'left-1'
                }`}
              >
                Median {money(median)}
              </span>
            </span>
          )}
        </div>
      </div>
      <div className="mt-1 ml-12 flex justify-between text-[10px] text-muted">
        <span>$0</span>
        <span>$500K</span>
        <span>$1M</span>
        <span>$1.5M+</span>
      </div>
    </div>
  );
}

export interface BreakdownItem {
  key: number;
  label: string;
  value: number;
  text: string;
  selected: boolean;
  detail: [string, string][];
}

/**
 * One row per value of a dimension. A count or a sum is a bar from zero; a
 * ratio or a price is a dot on a scale that spans only the values shown, since
 * bars from zero would all be the same length.
 */
export function BreakdownRows({
  items,
  zeroBased,
  onPick,
}: { items: BreakdownItem[]; zeroBased: boolean; onPick: (key: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  if (items.length === 0)
    return <p className="py-8 text-muted text-sm">No sales in this selection.</p>;
  const hi = Math.max(...items.map((d) => d.value));
  const lo = Math.min(...items.map((d) => d.value));
  return (
    <div className="grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 text-[13px]">
      {items.map((d) => (
        <Fragment key={d.key}>
          <button
            type="button"
            onClick={() => onPick(d.key)}
            title={d.selected ? 'Clear this filter' : `Show only ${d.label}`}
            className={`max-w-[11rem] truncate py-1 text-left hover:text-ink hover:underline ${
              d.selected ? 'font-semibold text-[#0E4534]' : 'text-ink2'
            }`}
          >
            {d.label}
          </button>
          <div
            className="relative flex h-6 min-w-0 items-center gap-2"
            onMouseEnter={() => setHover(d.key)}
            onMouseLeave={() => setHover(null)}
          >
            {zeroBased ? (
              <>
                <span
                  className="h-3 shrink-0 rounded-r"
                  style={{
                    width: `calc((100% - 6rem) * ${hi > 0 ? d.value / hi : 0})`,
                    minWidth: 2,
                    background: MARK,
                  }}
                />
                <span className="whitespace-nowrap text-ink tabular-nums">{d.text}</span>
              </>
            ) : (
              <>
                <span className="absolute inset-x-0 right-24 top-1/2 h-px bg-line" />
                <span
                  className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 h-2.5 w-2.5 rounded-full ring-2 ring-surface"
                  style={{
                    left: `calc((100% - 7rem) * ${hi > lo ? (d.value - lo) / (hi - lo) : 0.5} + 0.4rem)`,
                    background: MARK,
                  }}
                />
                <span className="absolute right-0 whitespace-nowrap text-ink tabular-nums">
                  {d.text}
                </span>
              </>
            )}
            {hover === d.key && (
              <div className="pointer-events-none absolute bottom-full left-0 z-10 mb-1 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg">
                <Tip title={d.label} rows={d.detail} />
              </div>
            )}
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export interface MapPoint {
  key: number;
  name: string;
  lat: number;
  lng: number;
  /** Zero draws no mark, but the place still takes part in the frame. */
  sales: number;
  selected: boolean;
  detail: [string, string][];
}

const MAP_W = 1000;
const MAP_H = 600;
const MAP_PAD = 34;

/**
 * Cities at their positions, sized by sales. Not a map — no base layer — but
 * north is up and distances are true, which is what "where is the market"
 * needs. The frame is fixed by every city in the file, so marks do not jump
 * when a filter empties some of them.
 */
export function CityMap({ points, onPick }: { points: MapPoint[]; onPick: (key: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;
  // One degree of longitude is cos(latitude) as long as one of latitude.
  const k = Math.cos((33.95 * Math.PI) / 180);
  const xs = points.map((p) => p.lng * k);
  const ys = points.map((p) => p.lat);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const spanX = Math.max(...xs) - x0 || 1;
  const spanY = Math.max(...ys) - y0 || 1;
  const scale = Math.min((MAP_W - MAP_PAD * 2) / spanX, (MAP_H - MAP_PAD * 2) / spanY);
  const offX = (MAP_W - spanX * scale) / 2;
  const offY = (MAP_H - spanY * scale) / 2;
  const most = Math.max(1, ...points.map((p) => p.sales));
  const marks = points
    .filter((p) => p.sales > 0)
    .map((p) => ({
      ...p,
      x: offX + (p.lng * k - x0) * scale,
      y: MAP_H - offY - (p.lat - y0) * scale,
      r: 4 + Math.sqrt(p.sales / most) * 30,
    }))
    .sort((a, b) => b.sales - a.sales);
  if (marks.length === 0)
    return <p className="py-8 text-muted text-sm">No sales in this selection.</p>;

  // Name the largest few, skipping a name that would sit on one already placed.
  const named: typeof marks = [];
  for (const m of marks.slice(0, 12)) {
    const y = m.y - m.r - 6;
    if (!named.some((o) => Math.abs(o.x - m.x) < 90 && Math.abs(o.y - o.r - 6 - y) < 18))
      named.push(m);
  }
  const hovered = marks.find((m) => m.key === hover);

  return (
    <div className="relative mx-auto max-w-4xl">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="block h-auto w-full" role="img">
        <title>Sales by city</title>
        {marks.map((m) => (
          <circle
            key={m.key}
            cx={m.x}
            cy={m.y}
            r={m.r}
            fill={MARK}
            fillOpacity={m.selected ? 1 : 0.7}
            stroke={m.selected ? '#313131' : '#fbf8f3'}
            strokeWidth={m.selected ? 3 : 2}
            role="button"
            tabIndex={0}
            aria-label={`${m.name}: ${whole(m.sales)} sales`}
            className="cursor-pointer outline-none focus-visible:stroke-[#0E4534]"
            onClick={() => onPick(m.key)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onPick(m.key);
            }}
            onMouseEnter={() => setHover(m.key)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(m.key)}
            onBlur={() => setHover(null)}
          />
        ))}
        {named.map((m) => (
          <text
            key={m.key}
            x={m.x}
            y={m.y - m.r - 6}
            textAnchor="middle"
            fontSize="15"
            fontWeight="500"
            fill="#313131"
            stroke="#fbf8f3"
            strokeWidth="4"
            paintOrder="stroke"
            strokeLinejoin="round"
            pointerEvents="none"
          >
            {m.name}
          </text>
        ))}
      </svg>
      {hovered && (
        <div
          className={`pointer-events-none absolute z-10 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg ${
            hovered.x > MAP_W * 0.6 ? '-translate-x-full' : ''
          }`}
          style={{
            left: `${(hovered.x / MAP_W) * 100}%`,
            top: `${((hovered.y + hovered.r) / MAP_H) * 100}%`,
          }}
        >
          <Tip title={hovered.name} rows={hovered.detail} />
        </div>
      )}
    </div>
  );
}

/** Five small columns, the latest in the mark colour: sales per year. */
export function Spark({ values }: { values: number[] }) {
  const top = Math.max(1, ...values);
  return (
    <span className="inline-flex h-4 items-end gap-0.5 align-middle" aria-hidden="true">
      {values.map((v, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: five fixed windows
          key={i}
          className="w-1.5 rounded-sm"
          style={{
            height: `${Math.max(8, (v / top) * 100)}%`,
            background: i === values.length - 1 ? MARK : 'rgba(49,49,49,0.28)',
          }}
        />
      ))}
    </span>
  );
}
