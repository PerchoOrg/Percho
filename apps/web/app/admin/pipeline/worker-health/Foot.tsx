'use client';

/**
 * The foot of the Mac mini page: what is looked up now and then, each closed
 * until asked for — past incidents, every queue's last transitions (owner
 * 2026-12-25: 「Recent transitions 没啥用 靠后」), and what paid clips cost.
 */
import type { ActivityEvent, SpendSnapshot } from '@/lib/worker-hub/activity';
import { formatAge, formatDuration, formatUsd } from '@/lib/worker-hub/format';
import type { HostAlertRow } from '@/lib/worker-hub/status';

/** A part of the page that opens. */
export function Fold({
  title,
  note,
  open,
  id,
  children,
}: { title: string; note: string; open?: boolean; id?: string; children: React.ReactNode }) {
  return (
    <details id={id} open={open} className="scroll-mt-16 rounded-2xl border border-line bg-surface">
      <summary className="cursor-pointer px-4 py-3 text-sm">
        <span className="font-semibold text-[13px]">{title}</span>
        <span className="ml-2 text-muted text-xs">{note}</span>
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

/** What went wrong lately and whether the email went out. Open ones first. */
export function Incidents({ rows }: { rows: HostAlertRow[] }) {
  const sorted = [...rows].sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt));
  return (
    <ul className="m-0 list-none space-y-1 p-0">
      {sorted.map((r) => (
        <li key={r.id} className="flex items-baseline gap-2 text-xs" title={r.detail}>
          <span className={`shrink-0 font-medium ${r.closedAt ? 'text-ink2' : 'text-red-600'}`}>
            {r.closedAt ? 'cleared' : 'open'}
          </span>
          <span className="min-w-0 truncate">{r.title}</span>
          <span className="ml-auto shrink-0 text-ink2">
            {formatAge(r.openedAt)}
            {r.closedAt
              ? ` · for ${formatDuration((Date.parse(r.closedAt) - Date.parse(r.openedAt)) / 1000)}`
              : ''}
            {r.emailed ? ' · emailed' : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The cost, and what it is.
 *
 * `cost_usd` is `usage.cost` off the provider's own response — what OpenRouter
 * says it billed for that generation, not a rate we multiply out. Local Ken
 * Burns and DepthFlow renders never write one, so a $0 day means no paid
 * generation ran, not that nothing rendered. The breakdown is here because the
 * owner's first question about the number was what it covered.
 */
export function PaidClips({ spend }: { spend: SpendSnapshot }) {
  const max = Math.max(0.01, ...spend.byDay.map((d) => d.usd));

  return (
    <div>
      <div className="mt-1.5 flex items-end gap-5">
        <div>
          <div className="font-semibold text-lg leading-none">{formatUsd(spend.today)}</div>
          <div className="text-[10px] text-ink2">today (UTC)</div>
        </div>
        <div>
          <div className="font-semibold text-lg leading-none">{formatUsd(spend.last7d)}</div>
          <div className="text-[10px] text-ink2">7 days · {spend.jobs7d} jobs</div>
        </div>
        <div className="ml-auto flex h-8 items-end gap-1">
          {spend.byDay.map((d) => (
            <span
              key={d.date}
              className={`w-2 rounded-t ${d.usd > 0 ? 'bg-amber-500/70' : 'bg-line'}`}
              style={{ height: `${Math.max(6, (d.usd / max) * 100)}%` }}
              title={`${d.date}: ${formatUsd(d.usd)}`}
            />
          ))}
        </div>
      </div>

      {spend.bySource.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {spend.bySource.map((s) => (
            <li key={s.label} className="flex items-baseline gap-2 text-[10px]">
              <span className="text-ink2">{s.label}</span>
              <span className="flex-1 border-line/60 border-b border-dotted" aria-hidden />
              <span className="text-ink2">{s.jobs} jobs</span>
              <span className="w-12 text-right font-medium">{formatUsd(s.usd)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const STATUS_CLASS: Record<string, string> = {
  ready: 'text-emerald-600',
  approved: 'text-emerald-600',
  done: 'text-emerald-600',
  failed: 'text-red-500',
  processing: 'text-blue-500',
  running: 'text-blue-500',
  submitting: 'text-blue-500',
};

/** The last transition of every queue, merged into one list: which one failed, and why. */
export function Transitions({ events }: { events: ActivityEvent[] }) {
  return (
    <ul className="m-0 max-h-96 list-none divide-y divide-line/60 overflow-auto p-0">
      {events.map((e) => (
        <li key={`${e.source}-${e.id}-${e.at}`} className="py-1.5 text-xs">
          <div className="flex items-center gap-2">
            <span className={`font-medium ${STATUS_CLASS[e.status] ?? 'text-ink2'}`}>
              {e.status}
            </span>
            <span>{e.source}</span>
            <span className="truncate text-ink2">{e.detail}</span>
            <span className="ml-auto shrink-0 text-ink2">{formatAge(e.at)}</span>
          </div>
          {e.error && <p className="mt-0.5 mb-0 line-clamp-2 text-red-600">{e.error}</p>}
        </li>
      ))}
    </ul>
  );
}
