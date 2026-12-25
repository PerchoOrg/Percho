'use client';

/**
 * What is wrong, in words, with the button that mends it beside it
 * (phase1268; owner 2026-12-25: 「显示1 problem 不知道是啥怎么修」 — the page
 * counted problems at the top and named them somewhere in a table of thirty
 * rows).
 */
import type { Alert } from '@/lib/worker-hub/alerts';
import { formatAge } from '@/lib/worker-hub/format';
import type { ProcessSnapshot } from '@/lib/worker-hub/host';
import { agentFamily } from '@/lib/worker-hub/host-parsers';
import { mayAsk } from '@/lib/worker-hub/services';
import { Pause, Play, RotateCw } from 'lucide-react';
import { Button, Dot } from './bits';
import type { Ask } from './types';

export interface Problem {
  key: string;
  level: 'error' | 'warn';
  title: string;
  detail: string;
  code: string;
  /** The services it is about; none for the machine or a line of work. */
  about: ProcessSnapshot[];
}

/** Alerts as things to look at: nine render workers on old code are one of them. */
export function problemsOf(alerts: Alert[], processes: ProcessSnapshot[]): Problem[] {
  const out: Problem[] = [];
  for (const a of alerts) {
    if (a.level === 'info') continue;
    const id = a.scope.kind === 'system' ? null : a.scope.id;
    const proc = a.scope.kind === 'process' ? processes.find((p) => p.id === id) : undefined;
    const together =
      proc && a.code === 'stale-code' && agentFamily(proc.id) === 'render' ? 'render' : null;
    const key = together ? `${together}:${a.code}` : `${a.scope.kind}:${id}:${a.code}`;
    const same = out.find((p) => p.key === key);
    if (same) {
      if (proc) same.about.push(proc);
      same.title = `${same.about.length} render workers run older code`;
      same.detail = same.detail
        .replace(/^It started/, 'They started')
        .replace('until it restarts', 'until they restart');
      continue;
    }
    out.push({
      key,
      level: a.level,
      title: a.title,
      detail: a.detail,
      code: a.code,
      about: proc ? [proc] : [],
    });
  }
  return out;
}

export function Problems({
  problems,
  loading,
  busy,
  updatedAt,
  paused,
  onAsk,
  onLog,
  onToggle,
  onRefresh,
}: {
  problems: Problem[];
  loading: boolean;
  busy: boolean;
  updatedAt: number | null;
  paused: boolean;
  onAsk: Ask;
  onLog: (id: string) => void;
  onToggle: () => void;
  onRefresh: () => void;
}) {
  const errors = problems.filter((p) => p.level === 'error').length;
  const warns = problems.length - errors;
  const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2">
        <Dot tone={loading ? 'off' : errors ? 'bad' : warns ? 'warn' : 'good'} />
        <h2 className="font-semibold text-[15px]">
          {loading
            ? 'Reading…'
            : problems.length === 0
              ? 'Nothing is wrong'
              : [
                  errors ? many(errors, 'problem') : '',
                  warns ? `${many(warns, 'thing')} to know` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
        </h2>
        <span className="ml-auto flex items-center gap-1.5 text-muted text-xs">
          {updatedAt ? formatAge(new Date(updatedAt).toISOString()) : ''}
          <button
            type="button"
            onClick={onToggle}
            title={paused ? 'Start reading again' : 'Stop reading every few seconds'}
            className="rounded border border-line p-1 hover:text-ink"
          >
            {paused ? <Play size={12} /> : <Pause size={12} />}
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Read now"
            className="rounded border border-line p-1 hover:text-ink"
          >
            <RotateCw size={12} />
          </button>
        </span>
      </div>
      {problems.length > 0 ? (
        <ul className="mt-3 mb-0 list-none space-y-2.5 p-0">
          {problems.map((p) => (
            <li
              key={p.key}
              className={`rounded-xl border p-3 ${
                p.level === 'error' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="font-semibold text-sm">{p.title}</div>
              <p className="mt-0.5 mb-0 text-[13px] text-ink2">{p.detail}</p>
              <Mend problem={p} busy={busy} onAsk={onAsk} onLog={onLog} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** The buttons that fit a problem, the likeliest first. */
function Mend({
  problem: { code, about },
  busy,
  onAsk,
  onLog,
}: { problem: Problem; busy: boolean; onAsk: Ask; onLog: (id: string) => void }) {
  const first = about[0];
  if (!first) return null;
  const off = code === 'down' && first.loaded === false;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {off ? (
        <Button main disabled={busy} onClick={() => onAsk('start', about)}>
          Start
        </Button>
      ) : code === 'stale-code' && mayAsk(first.id, 'drain') ? (
        <>
          <Button main disabled={busy} onClick={() => onAsk('drain', about)}>
            Restart when free
          </Button>
          <Button disabled={busy} onClick={() => onAsk('restart', about)}>
            Restart now
          </Button>
        </>
      ) : (
        <Button main disabled={busy} onClick={() => onAsk('restart', about)}>
          {first.schedule ? 'Run now' : 'Restart'}
        </Button>
      )}
      {code === 'down' && mayAsk(first.id, 'stop') ? (
        <Button disabled={busy} onClick={() => onAsk('stop', about)}>
          Leave it off
        </Button>
      ) : null}
      <Button onClick={() => onLog(first.id)}>Log</Button>
    </div>
  );
}
