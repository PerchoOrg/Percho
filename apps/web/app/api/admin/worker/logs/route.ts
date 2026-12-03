/**
 * GET /api/admin/worker/logs?source=<agent id>&q=&noise=&limit=
 *
 * Tails one agent's log. The path comes from that agent's plist, never from
 * the request — `source` only selects one of the Mac's own agents.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { findManaged, isWorkerHost, loadProcesses, tailLog } from '@/lib/worker-hub/host';
import { parseLogChunk } from '@/lib/worker-hub/host-parsers';
import { readHostStatus } from '@/lib/worker-hub/status';
import { WorkerLogQuery } from '@/lib/zod/worker-hub';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { searchParams } = new URL(req.url);
  const parsed = WorkerLogQuery.safeParse({
    source: searchParams.get('source') ?? '',
    q: searchParams.get('q') ?? undefined,
    noise: searchParams.get('noise') ?? '1',
    limit: searchParams.get('limit') ?? 300,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'bad request' },
      { status: 400 },
    );
  }

  try {
    // Off the Mac: the last lines of the log as its last report carried them.
    // Enough to see what a stopped agent said last; the whole file is read on
    // the Mac.
    if (!isWorkerHost()) {
      const status = await readHostStatus();
      const proc = status?.report.processes.find((p) => p.id === parsed.data.source);
      if (!status || !proc) return NextResponse.json({ available: false, reason: 'No report.' });
      const lines = status.report.logs[proc.id] ?? [];
      return NextResponse.json({
        available: true,
        path: proc.logPath ?? '',
        totalBytes: proc.logBytes ?? 0,
        modifiedAt: proc.logModifiedAt,
        lines: parseLogChunk(lines.join('\n'), {
          query: parsed.data.q,
          hideNoise: false,
          limit: parsed.data.limit,
        }),
        truncated: true,
        reported: true,
      });
    }

    const spec = await findManaged(parsed.data.source);
    if (!spec) return NextResponse.json({ error: 'unknown agent' }, { status: 400 });

    const proc = (await loadProcesses()).find((p) => p.id === spec.id);
    if (!proc?.logPath) {
      return NextResponse.json({ available: false, reason: `${spec.name} is not installed here.` });
    }

    const tail = await tailLog(proc.logPath, {
      query: parsed.data.q,
      hideNoise: parsed.data.noise === '1',
      limit: parsed.data.limit,
    });
    return NextResponse.json({ available: true, ...tail });
  } catch (e) {
    return NextResponse.json(
      { available: false, reason: e instanceof Error ? e.message : 'log read failed' },
      { status: 500 },
    );
  }
}
