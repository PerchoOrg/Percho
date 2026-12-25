'use client';

/** The Mac itself: how hard it works, what is nearly used up, and its last day. */
import { CPU_WARN_PCT, REPORT_STALE_SEC } from '@/lib/worker-hub/alerts';
import { formatBytes, formatDuration } from '@/lib/worker-hub/format';
import type { HistoryBucket } from '@/lib/worker-hub/report';
import { Panel } from './bits';
import type { HostResponse } from './types';

export function Machine({
  host,
  reportAge,
}: {
  host: HostResponse | null;
  /** Seconds since the Mac's report; null when the readings were taken now. */
  reportAge: number | null;
}) {
  const system = host?.system;
  const { stream = null, codex = null } = host?.limits ?? {};
  return (
    <Panel title="The Mac">
      {system ? (
        <>
          <p className="mt-0 mb-3 text-ink2 text-xs">
            Up for {formatDuration(system.uptimeSec)}
            {reportAge !== null ? (
              <span className={reportAge > REPORT_STALE_SEC ? 'font-medium text-red-600' : ''}>
                {' '}
                · heard from {formatDuration(reportAge)} ago
              </span>
            ) : null}
            {host?.tunnel ? ` · tunnel to your phone ${host.tunnel.running ? 'up' : 'down'}` : ''}
          </p>
          <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
            <Meter label="CPU" pct={system.cpuPct} hint="busy is good: it is making films" calm />
            <Meter
              label="Memory"
              pct={system.memory.usedPct}
              hint={`${formatBytes(system.memory.availableBytes)} free`}
            />
            <Meter
              label="Disk"
              pct={system.disk?.usedPct ?? null}
              hint={system.disk ? `${formatBytes(system.disk.freeBytes)} free` : 'not read'}
            />
            <Meter
              label="Video storage"
              pct={stream ? (stream.usedMin / stream.limitMin) * 100 : null}
              hint={
                stream
                  ? `${Math.round(stream.usedMin).toLocaleString()} of ${stream.limitMin.toLocaleString()} min on Cloudflare`
                  : 'not read yet'
              }
            />
            <Meter
              label="Codex week"
              pct={codex?.usedPct ?? null}
              hint={
                codex?.resetsAt
                  ? `starts again ${new Date(codex.resetsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                  : 'research and scripts'
              }
              calm
            />
          </div>
          {host?.history ? <LastDay history={host.history} /> : null}
        </>
      ) : (
        <p className="m-0 text-ink2 text-sm">{host?.reason ?? 'Reading…'}</p>
      )}
    </Panel>
  );
}

function Meter({
  label,
  pct,
  hint,
  calm = false,
}: {
  label: string;
  /** 0–100; null when it was not read. */
  pct: number | null;
  hint: string;
  /** Full is no trouble by itself. */
  calm?: boolean;
}) {
  const tone =
    calm || pct === null || pct < 85 ? 'bg-green' : pct >= 93 ? 'bg-red-500' : 'bg-amber-500';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-ink2">{label}</span>
        <span className="font-semibold text-sm tabular-nums">
          {pct === null ? '—' : `${pct.toFixed(0)}%`}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg">
        <div
          className={`h-full rounded-full ${tone}`}
          style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }}
        />
      </div>
      <div className="mt-0.5 text-[11px] text-muted">{hint}</div>
    </div>
  );
}

/**
 * The last 24 hours, a quarter-hour a bar. A gap is the Mac sending nothing —
 * off, asleep or offline — and reads as a gap.
 */
function LastDay({ history }: { history: HistoryBucket[] }) {
  const strips: {
    label: string;
    height: (b: HistoryBucket) => number | null;
    bad: (b: HistoryBucket) => boolean;
    tip: (b: HistoryBucket) => string;
  }[] = [
    {
      label: 'CPU',
      height: (b) => b.cpu,
      bad: (b) => (b.cpu ?? 0) >= CPU_WARN_PCT,
      tip: (b) => `CPU ${(b.cpu ?? 0).toFixed(0)}%`,
    },
    {
      label: 'Services up',
      height: (b) => (b.up === null || !b.total ? null : (b.up / b.total) * 100),
      bad: (b) => b.up !== null && b.total !== null && b.up < b.total,
      tip: (b) => `${b.up} of ${b.total} up`,
    },
  ];
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (
    <div className="mt-4 space-y-1.5">
      <div className="text-muted text-xs">Last 24 hours</div>
      {strips.map((strip) => (
        <div key={strip.label} className="flex items-end gap-2">
          <span className="w-20 shrink-0 text-ink2 text-xs">{strip.label}</span>
          <div className="flex h-5 flex-1 items-end gap-px">
            {history.map((b) => {
              const h = strip.height(b);
              return (
                <span
                  key={b.at}
                  suppressHydrationWarning
                  className={`flex-1 rounded-sm ${
                    h === null ? 'bg-transparent' : strip.bad(b) ? 'bg-red-500/70' : 'bg-green/50'
                  }`}
                  style={{ height: `${h === null ? 0 : Math.max(8, h)}%` }}
                  title={h === null ? `${time(b.at)}: no report` : `${time(b.at)}: ${strip.tip(b)}`}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
