'use client';

/** The Mac itself, how hard it works and its last day; and what may run out. */
import { CPU_WARN_PCT, REPORT_STALE_SEC } from '@/lib/worker-hub/alerts';
import { formatAge, formatBytes, formatDuration } from '@/lib/worker-hub/format';
import type { HistoryBucket } from '@/lib/worker-hub/report';
import { FILES_INCLUDED_GB, type HostWatched, gb, pctOf } from '@/lib/worker-hub/watched';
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
              hint={
                system.disk
                  ? `${formatBytes(system.disk.freeBytes)} free${
                      system.disk.nowBytes === undefined
                        ? ''
                        : `, ${formatBytes(system.disk.nowBytes)} right now`
                    }`
                  : 'not read'
              }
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

/** What may run out or go quiet with nothing crashed; read every ten minutes. */
export function RunningOut({ watched }: { watched: HostWatched | null | undefined }) {
  if (!watched) return null;
  const { stream, codex, db, files, voice, homes } = watched;
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return (
    <Panel title="What may run out" note={`Read ${formatAge(watched.at)}; every ten minutes.`}>
      <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
        <Meter
          label="Video storage"
          pct={stream ? pctOf(stream.usedMin, stream.limitMin) : null}
          hint={
            stream
              ? `${Math.round(stream.usedMin).toLocaleString()} of ${stream.limitMin.toLocaleString()} min, Cloudflare`
              : 'not read'
          }
        />
        <Meter
          label="File storage"
          pct={files ? pctOf(gb(files.bytes), FILES_INCLUDED_GB) : null}
          hint={
            files
              ? `${gb(files.bytes).toFixed(0)} of ${FILES_INCLUDED_GB} GB, Supabase`
              : 'not read'
          }
        />
        <Meter
          label="Database disk"
          pct={db ? pctOf(db.usedBytes, db.totalBytes) : null}
          hint={
            db ? `${gb(db.usedBytes).toFixed(1)} of ${gb(db.totalBytes).toFixed(1)} GB` : 'not read'
          }
        />
        <Meter
          label="Codex week"
          pct={codex?.usedPct ?? null}
          hint={codex?.resetsAt ? `starts again ${day(codex.resetsAt)}` : 'research and scripts'}
          calm
        />
        <div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-ink2">Voices today</span>
            <span className="font-semibold text-sm tabular-nums">
              {voice ? voice.made.toLocaleString() : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {!voice
              ? 'none made since counting began'
              : voice.spent > 0
                ? `Google has refused ${voice.spent} of 3 voice models for today`
                : 'Google has refused none'}
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="text-ink2">Homes for sale</span>
            <span className="font-semibold text-sm tabular-nums">
              {homes ? homes.live.toLocaleString() : '—'}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {homes
              ? `${homes.new24h} new in a day · updated ${formatAge(homes.syncedAt)}`
              : 'not read'}
          </div>
        </div>
      </div>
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
