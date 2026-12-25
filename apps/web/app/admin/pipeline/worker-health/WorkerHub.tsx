'use client';

/**
 * The Mac mini, on one page: what is wrong and how to mend it, what the Mac
 * is working through, and the services that do it.
 *
 * Owner 2026-08-21 asked for one big table of everything, and it was that
 * until 2026-12-25: 「显示1 problem 不知道是啥怎么修 / Recent transitions 没啥用
 * 靠后 / Queue 能不能优化下 简洁一点 我看不懂这么多哪些有用 给点注释」
 * (phase1268). So: problems first, each with its button; six lines of work and
 * a line a service, in words; the rest folded at the foot.
 *
 * It polls rather than rendering once: the question this page answers ("is it
 * moving?") is only answerable over time. Two cadences — `/host` is one row,
 * `/metrics` is ~40 small PostgREST counts. Pausing stops both, so a tab left
 * open on this page does not poll Supabase forever.
 *
 * Off the Mac — which is where this page is opened — `/host` answers with the
 * Mac's own last report (phase605). The report's age is itself a reading:
 * five missed reports and the page says the Mac has gone quiet rather than
 * showing its last words as the present.
 */

import { REPORT_STALE_SEC, deriveAlerts } from '@/lib/worker-hub/alerts';
import type { ProcessSnapshot } from '@/lib/worker-hub/host';
import { agentFamily } from '@/lib/worker-hub/host-parsers';
import { reportAgeSec } from '@/lib/worker-hub/report';
import { type ServiceAction, serviceOf } from '@/lib/worker-hub/services';
import { useCallback, useEffect, useState } from 'react';
import { CleanupPanel } from './CleanupPanel';
import { Fold, Incidents, PaidClips, Transitions } from './Foot';
import { LogViewer } from './LogViewer';
import { Machine, RunningOut } from './Machine';
import { Problems, problemsOf } from './Problems';
import { Services } from './Services';
import { WorkTable } from './WorkTable';
import type { HostResponse, MetricsResponse } from './types';

/** The Mac reports every 30 s; asking more often than this reads the same row. */
const HOST_POLL_MS = 10_000;
const METRICS_POLL_MS = 15_000;

/** What is said before a service is touched; null where nothing is lost by it. */
function warningOf(action: ServiceAction, of: ProcessSnapshot[], making: boolean): string | null {
  const [first] = of;
  if (!first) return null;
  const name = of.length > 1 ? `${of.length} render workers` : first.name;
  if (action === 'stop')
    return `Switch off ${name}? ${serviceOf(first.id)?.without ?? ''} It stays off until you start it here.`;
  if (action === 'restart' && making && agentFamily(first.id) === 'render')
    return `Restart ${name} now? What is being made is dropped and made again: it is back in line within half an hour. "Restart when free" loses nothing.`;
  return null;
}

const SAID: Record<ServiceAction, string> = {
  restart: 'restart asked for',
  start: 'start asked for',
  stop: 'switching off',
  drain: 'each starts again when the job in its hands is done',
};

export function WorkerHub() {
  const [host, setHost] = useState<HostResponse | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [paused, setPaused] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [log, setLog] = useState<string | null>(null);

  const loadHost = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/worker/host', { cache: 'no-store' });
      setHost((await res.json()) as HostResponse);
      setUpdatedAt(Date.now());
    } catch {
      setHost({ available: false, reason: 'The page cannot reach percho.co.' });
    }
  }, []);

  const loadMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/worker/metrics', { cache: 'no-store' });
      setMetrics((await res.json()) as MetricsResponse);
    } catch {
      setMetrics({ error: 'The page cannot reach percho.co.' });
    }
  }, []);

  useEffect(() => {
    void loadHost();
    void loadMetrics();
  }, [loadHost, loadMetrics]);

  useEffect(() => {
    if (paused) return;
    const a = setInterval(() => void loadHost(), HOST_POLL_MS);
    const b = setInterval(() => void loadMetrics(), METRICS_POLL_MS);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [paused, loadHost, loadMetrics]);

  const processes = host?.processes ?? [];
  const queues = metrics?.queues ?? [];

  async function ask(action: ServiceAction, of: ProcessSnapshot[]) {
    const making = queues.some((q) => q.worker === 'render' && q.active > 0);
    const warning = warningOf(action, of, making);
    if (warning && !window.confirm(warning)) return;
    setBusy(true);
    setNotice(null);
    const name = of.length > 1 ? `${of.length} render workers` : (of[0]?.name ?? '');
    // One word to the Mac reaches every render worker: they watch one file.
    const ids = action === 'drain' ? of.slice(0, 1).map((p) => p.id) : of.map((p) => p.id);
    try {
      const res = await fetch('/api/admin/worker/service', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ids }),
      });
      const body = (await res.json()) as { queued?: boolean; error?: string };
      setNotice(
        res.ok
          ? `${name}: ${SAID[action]}.${body.queued ? ' The Mac does it within half a minute.' : ''}`
          : `${name}: not done — ${body.error ?? res.status}`,
      );
      await loadHost();
    } catch (e) {
      setNotice(`${name}: not done — ${e instanceof Error ? e.message : 'unknown'}`);
    } finally {
      setBusy(false);
    }
  }
  const showLog = (id: string) => {
    setLog(id);
    requestAnimationFrame(() => document.getElementById('log')?.scrollIntoView());
  };

  // `updatedAt` moves with every poll, so the age is re-read as often as the row.
  const reportAge = reportAgeSec(host?.reportedAt ?? null, updatedAt ?? Date.now());
  const alerts = deriveAlerts({
    processes,
    system: host?.system ?? null,
    queues,
    reportAgeSec: reportAge,
    watched: host?.watched,
  });

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <Problems
          problems={problemsOf(alerts, processes)}
          loading={host === null || metrics === null}
          busy={busy}
          updatedAt={updatedAt}
          paused={paused}
          onAsk={(action, of) => void ask(action, of)}
          onLog={showLog}
          onToggle={() => setPaused((v) => !v)}
          onRefresh={() => {
            void loadHost();
            void loadMetrics();
          }}
        />
        <div className="space-y-3">
          <Machine host={host} reportAge={reportAge} />
          <RunningOut watched={host?.watched} />
        </div>
      </div>

      {notice ? (
        <p className="m-0 rounded-xl border border-green/40 bg-green/5 px-4 py-2 text-sm">
          {notice}
        </p>
      ) : null}

      <WorkTable queues={queues} alerts={alerts} error={metrics?.error} />
      <Services
        processes={processes}
        lastKnown={reportAge !== null && reportAge > REPORT_STALE_SEC}
        busy={busy}
        onAsk={(action, of) => void ask(action, of)}
        onLog={showLog}
      />

      {log ? (
        <div id="log" className="scroll-mt-16">
          <LogViewer
            key={log}
            first={log}
            sources={processes.map((p) => ({ id: p.id, name: p.name, logPath: p.logPath }))}
          />
        </div>
      ) : null}

      <Fold
        title="Storage"
        note="cuts on Cloudflare that nothing plays any more, and how to clear them"
      >
        <CleanupPanel />
      </Fold>
      {host?.incidents?.length ? (
        <Fold
          title="Past incidents"
          note="an email goes out when one lasts two minutes, and when it clears"
        >
          <Incidents rows={host.incidents} />
        </Fold>
      ) : null}
      {metrics?.spend ? (
        <Fold
          title="Paid clips"
          note="what OpenRouter billed for Seedance; everything made on the Mac is free"
        >
          <PaidClips spend={metrics.spend} />
        </Fold>
      ) : null}
      {metrics?.activity?.length ? (
        <Fold title="Recent transitions" note="the last thing each queue did, for finding an error">
          <Transitions events={metrics.activity} />
        </Fold>
      ) : null}
    </div>
  );
}
