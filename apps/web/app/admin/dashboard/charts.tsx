'use client';

/**
 * The Dashboard's two chart forms (phase608), drawn by hand — an SVG path and
 * some divs, no chart library in the bundle.
 *
 * `LineChart` is for things that run over time on one scale: DAU / WAU / MAU,
 * and the retention curve. `ColumnChart` is for a count per day. Both answer
 * the pointer: a column shows its day and figure, a line chart shows every
 * series at that day.
 */

import { useState } from 'react';

export interface LineSeries {
  name: string;
  /** A colour for the mark only; text stays ink. */
  color: string;
  values: (number | null)[];
}

/**
 * Series colours for the one chart with three lines. The first three slots of
 * the validated categorical palette, checked against this page's card surface
 * (`validate_palette.js`, light, #fbf8f3): all gates pass; the third is under
 * 3:1 on the surface, which is why every line also carries its name and last
 * figure in words.
 */
export const SERIES_COLORS = ['#2a78d6', '#eb6834', '#1baf7a'] as const;
export const BRAND_GREEN = '#0E4534';

export function LineChart({
  title,
  labels,
  series,
  max,
  format = (v) => String(v),
  tip,
}: {
  /** What the chart is, for a screen reader. */
  title: string;
  /** One per point, shown at the pointer and at both ends of the axis. */
  labels: string[];
  series: LineSeries[];
  /** Top of the scale; the largest value when left out. */
  max?: number;
  format?: (v: number) => string;
  /** Replaces the per-series lines of the pointer's box for point `i`. */
  tip?: (i: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length;
  const top = Math.max(
    1,
    max ?? Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))),
  );
  const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / top) * 100;

  const path = (values: (number | null)[]) => {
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
    return d;
  };

  const last = (s: LineSeries) => {
    for (let i = s.values.length - 1; i >= 0; i--) {
      const v = s.values[i];
      if (v !== null && v !== undefined) return v;
    }
    return null;
  };

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {series.map((s) => {
            const v = last(s);
            return (
              <span key={s.name} className="flex items-center gap-1.5 text-ink2">
                <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
                {s.name}
                <span className="font-semibold text-ink tabular-nums">
                  {v === null ? '—' : format(v)}
                </span>
              </span>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <div className="flex h-36 flex-col justify-between text-right text-[10px] text-muted tabular-nums">
          <span>{format(top)}</span>
          <span>{format(top / 2)}</span>
          <span>{format(0)}</span>
        </div>
        <div
          className="relative h-36 flex-1"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - box.left) / Math.max(1, box.width);
            setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))));
          }}
        >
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
            {series.map((s) => (
              <path
                key={s.name}
                d={path(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </svg>
          {hover !== null && (
            <>
              <span
                className="pointer-events-none absolute inset-y-0 w-px bg-ink2/40"
                style={{ left: `${x(hover)}%` }}
              />
              {series.map((s) => {
                const v = s.values[hover];
                return v === null || v === undefined ? null : (
                  <span
                    key={s.name}
                    className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface"
                    style={{ left: `${x(hover)}%`, top: `${y(v)}%`, background: s.color }}
                  />
                );
              })}
              <div
                className={`pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg ${
                  x(hover) > 60 ? '-translate-x-full' : ''
                }`}
                style={{ left: `calc(${x(hover)}% + ${x(hover) > 60 ? -8 : 8}px)` }}
              >
                <div className="font-medium">{labels[hover]}</div>
                {tip ? (
                  <div>{tip(hover)}</div>
                ) : (
                  series.map((s) => {
                    const v = s.values[hover];
                    return (
                      <div key={s.name} className="tabular-nums">
                        {s.name} {v === null || v === undefined ? '—' : format(v)}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-8 text-[10px] text-muted">
        <span>{labels[0]}</span>
        <span>{labels[n - 1]}</span>
      </div>
    </div>
  );
}

export function ColumnChart({
  points,
}: {
  points: { label: string; value: number }[];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const top = Math.max(1, ...points.map((p) => p.value));
  return (
    <div>
      <div className="flex gap-2">
        <div className="flex h-24 flex-col justify-between text-right text-[10px] text-muted tabular-nums">
          <span>{top}</span>
          <span>0</span>
        </div>
        <div
          className="flex h-24 flex-1 items-end gap-0.5 border-line border-b"
          onMouseLeave={() => setHover(null)}
        >
          {points.map((p, i) => (
            <div
              key={p.label}
              className="relative flex h-full flex-1 items-end"
              onMouseEnter={() => setHover(i)}
            >
              <span
                className="block w-full rounded-t"
                style={{
                  height: `${(p.value / top) * 100}%`,
                  background: BRAND_GREEN,
                  opacity: hover === null || hover === i ? 1 : 0.55,
                }}
              />
              {hover === i && (
                <span className="-translate-x-1/2 pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-bg tabular-nums">
                  {p.label}: {p.value}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between pl-6 text-[10px] text-muted">
        <span>{points[0]?.label}</span>
        <span>{points[points.length - 1]?.label}</span>
      </div>
    </div>
  );
}
