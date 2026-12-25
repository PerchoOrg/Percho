'use client';

/**
 * The programs that do the work: what each is for, whether it is up, and what
 * can be asked of it (phase1268). The nine render workers are one line — they
 * are nine of the same — and pids, memory and commits are behind "Technical
 * details", for whoever mends one.
 */
import { formatAge, formatBytes, formatDuration } from '@/lib/worker-hub/format';
import type { ProcessSnapshot } from '@/lib/worker-hub/host';
import { agentFamily } from '@/lib/worker-hub/host-parsers';
import { mayAsk, serviceOf } from '@/lib/worker-hub/services';
import { Button, Dot, Panel } from './bits';
import type { Ask } from './types';

interface Line {
  key: string;
  name: string;
  what: string;
  of: ProcessSnapshot[];
}

function linesOf(processes: ProcessSnapshot[]): Line[] {
  const render = processes.filter((p) => agentFamily(p.id) === 'render');
  const rest = processes.filter((p) => agentFamily(p.id) !== 'render');
  const line = (name: string, of: ProcessSnapshot[]): Line => ({
    key: of[0]?.id ?? name,
    name,
    what: (of[0] && serviceOf(of[0].id)?.what) ?? '',
    of,
  });
  return [
    ...(render.length > 0 ? [line('Render workers', render)] : []),
    ...rest.map((p) => line(p.name, [p])),
  ];
}

const outdated = (p: ProcessSnapshot) => p.stale && !serviceOf(p.id)?.fresh;

function stateOf(of: ProcessSnapshot[]): { tone: 'good' | 'warn' | 'bad' | 'off'; words: string } {
  const [p] = of;
  if (!p) return { tone: 'off', words: '' };
  const on = of.filter((x) => !x.off);
  if (on.length === 0) return { tone: 'off', words: 'Switched off' };
  if (of.length > 1) {
    const up = on.filter((x) => x.running).length;
    const stale = on.filter(outdated).length;
    return {
      tone: up < on.length ? 'bad' : stale ? 'warn' : 'good',
      words: `${up} of ${on.length} running${stale ? ` · ${stale === on.length ? 'all' : stale} on older code` : ''}`,
    };
  }
  if (p.loaded === false && !p.running) return { tone: 'bad', words: 'Switched off by hand' };
  if (p.running)
    return outdated(p)
      ? { tone: 'warn', words: `Running ${formatDuration(p.uptimeSec)} · on older code` }
      : { tone: 'good', words: `Running ${formatDuration(p.uptimeSec)}` };
  if (p.schedule) {
    const failed = p.lastExitCode !== null && p.lastExitCode !== 0;
    return {
      tone: failed ? 'bad' : 'good',
      words: `${failed ? 'Last run failed' : p.lastRunAt ? `Last ran ${formatAge(p.lastRunAt)}` : 'Has not run yet'} · runs ${p.schedule.label}`,
    };
  }
  return { tone: 'bad', words: 'Not running' };
}

export function Services({
  processes,
  lastKnown,
  busy,
  onAsk,
  onLog,
}: {
  processes: ProcessSnapshot[];
  /** The Mac has gone quiet: this is what it last said, not what is. */
  lastKnown: boolean;
  busy: boolean;
  onAsk: Ask;
  onLog: (id: string) => void;
}) {
  const installed = processes.filter((p) => p.installed);
  return (
    <Panel
      title="Services"
      note={
        lastKnown
          ? 'As the Mac last reported them; it has gone quiet since.'
          : 'The programs that do the work. Restart one that misbehaves; switch one off to save what it uses — it stays off until you start it here, and nothing is reported about it.'
      }
    >
      <ul className="m-0 list-none divide-y divide-line/60 p-0">
        {linesOf(installed).map(({ key, name, what, of }) => {
          const state = stateOf(of);
          const [p] = of;
          if (!p) return null;
          const on = of.filter((x) => !x.off && (x.running || x.loaded !== false));
          const off = of.filter((x) => !on.includes(x));
          const makes = agentFamily(p.id) === 'render';
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
              <div className="min-w-0 flex-1 basis-64">
                <div className="font-medium text-sm">{name}</div>
                <div className="text-ink2 text-xs">{what}</div>
              </div>
              <div className="flex w-full items-center gap-2 text-ink2 text-xs sm:w-72">
                <Dot tone={lastKnown ? 'off' : state.tone} />
                {state.words}
              </div>
              <div className="flex gap-1.5 sm:w-[21rem] sm:justify-end">
                {off.length > 0 ? (
                  <Button main disabled={busy} onClick={() => onAsk('start', off)}>
                    Start
                  </Button>
                ) : null}
                {on.length > 0 && makes ? (
                  <Button
                    disabled={busy}
                    onClick={() => onAsk('drain', on)}
                    title="Each starts again on the newest code once the job in its hands is done"
                  >
                    Restart when free
                  </Button>
                ) : null}
                {on.length > 0 ? (
                  <Button disabled={busy} onClick={() => onAsk('restart', on)}>
                    {p.schedule ? 'Run now' : makes ? 'Restart now' : 'Restart'}
                  </Button>
                ) : null}
                {on.length > 0 && mayAsk(p.id, 'stop') ? (
                  <Button disabled={busy} onClick={() => onAsk('stop', on)}>
                    Stop
                  </Button>
                ) : null}
                <Button onClick={() => onLog(p.id)}>Log</Button>
              </div>
            </li>
          );
        })}
      </ul>
      <details className="mt-2">
        <summary className="cursor-pointer text-ink2 text-xs">Technical details</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-line border-b text-ink2">
                {['Agent', 'pid', 'Up', 'CPU', 'Memory', 'Starts', 'Exit', 'Log', 'Code'].map(
                  (h) => (
                    <th key={h} className="px-2 py-1 font-medium">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {installed.map((p) => (
                <tr key={p.id} className="border-line/60 border-b last:border-0">
                  <td className="px-2 py-1 font-mono">{p.id}</td>
                  <td className="px-2 py-1">{p.pid ?? '—'}</td>
                  <td className="px-2 py-1">{formatDuration(p.uptimeSec)}</td>
                  <td className="px-2 py-1">
                    {p.cpuPct === null ? '—' : `${p.cpuPct.toFixed(1)}%`}
                  </td>
                  <td className="px-2 py-1">{formatBytes(p.rssBytes)}</td>
                  <td className="px-2 py-1">{p.runs ?? '—'}</td>
                  <td className="px-2 py-1">{p.lastExitCode ?? '—'}</td>
                  <td className="px-2 py-1">
                    {formatAge(p.logModifiedAt)} · {formatBytes(p.logBytes)}
                  </td>
                  <td className="px-2 py-1">
                    {p.repo
                      ? `${p.repo.sha}${p.repo.behind ? ` · ${p.repo.behind} behind` : ''}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Panel>
  );
}
