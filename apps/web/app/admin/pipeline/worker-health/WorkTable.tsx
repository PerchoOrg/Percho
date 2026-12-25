'use client';

/**
 * What the Mac is working through, a line a kind of work, each with what it
 * is under its name (phase1268; owner: 「Queue 能不能优化下 简洁一点 我看不懂
 * 这么多哪些有用 给点注释」). Until then: nine columns, a row a table.
 */
import { type Alert, alertsFor, worstLevel } from '@/lib/worker-hub/alerts';
import { formatAge, formatDuration } from '@/lib/worker-hub/format';
import type { QueueSnapshot } from '@/lib/worker-hub/queues';
import Link from 'next/link';
import { Dot, Panel } from './bits';

function stateOf(q: QueueSnapshot): string {
  if (q.etaMin !== null) return `About ${formatDuration(q.etaMin * 60)} to go`;
  if (q.active > 0) return 'Working';
  if (q.waiting > 0)
    return q.oldestWaitingAt ? `First in line came ${formatAge(q.oldestWaitingAt)}` : 'In line';
  return 'Nothing waiting';
}

export function WorkTable({
  queues,
  alerts,
  error,
}: { queues: QueueSnapshot[]; alerts: Alert[]; error?: string }) {
  return (
    <Panel
      title="Work"
      note="In the order it is served: what is higher up goes first. Done and failed are of the last 24 hours."
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-line border-b text-ink2 text-xs">
              <th className="px-2 py-1.5 font-medium">What</th>
              <th className="px-2 py-1.5 text-right font-medium">Now</th>
              <th className="px-2 py-1.5 text-right font-medium">Waiting</th>
              <th className="px-2 py-1.5 text-right font-medium">Done</th>
              <th className="px-2 py-1.5 text-right font-medium">Failed</th>
              <th className="px-2 py-1.5 pl-5 font-medium">How it goes</th>
            </tr>
          </thead>
          <tbody>
            {queues.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-2 py-4 text-ink2">
                  {error ?? 'Reading…'}
                </td>
              </tr>
            ) : null}
            {queues.map((q) => {
              const own = alertsFor(alerts, 'queue', q.id).filter((a) => a.level !== 'info');
              const worst = worstLevel(own);
              return (
                <tr key={q.id} className="border-line/60 border-b align-top last:border-0">
                  <td className="max-w-md px-2 py-2">
                    <div className="font-medium">{q.label}</div>
                    <div className="text-ink2 text-xs">{q.hint}</div>
                  </td>
                  <Count n={q.active} />
                  <Count n={q.waiting} />
                  <Count n={q.done24h} />
                  <td className="px-2 py-2 text-right tabular-nums">
                    {q.failed24h === 0 ? (
                      ''
                    ) : q.id === 'films' ? (
                      <Link
                        href="/review?q=fixing"
                        className="font-semibold text-red-700 underline"
                        title="Stopped, and waiting on somebody: Try again is on Review"
                      >
                        {q.failed24h}
                      </Link>
                    ) : (
                      <span className="font-semibold text-red-700">{q.failed24h}</span>
                    )}
                  </td>
                  <td className="px-2 py-2 pl-5">
                    <span className="flex items-baseline gap-2">
                      <Dot
                        tone={
                          worst === 'error'
                            ? 'bad'
                            : worst === 'warn'
                              ? 'warn'
                              : q.active + q.waiting > 0
                                ? 'good'
                                : 'off'
                        }
                      />
                      <span className={worst ? '' : 'text-ink2'}>
                        {own[0] ? own[0].title.replace(`${q.label}: `, '') : stateOf(q)}
                      </span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Count({ n }: { n: number | null }) {
  return (
    <td className={`px-2 py-2 text-right tabular-nums ${n ? 'font-semibold' : 'text-muted'}`}>
      {n === null ? '—' : n.toLocaleString()}
    </td>
  );
}
