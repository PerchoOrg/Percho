/**
 * POST /api/admin/worker/service — restart, start, stop or drain services on
 * the Mac mini (`lib/worker-hub/services.ts` says which may be asked of what).
 *
 *   body { action: 'restart' | 'start' | 'stop' | 'drain', ids: [agent id…] }
 *   → 200 { ok: true, queued?: true } | 400 | 403
 *
 * Restart is here because a long-lived worker keeps running the code it
 * booted with: merging a fix to `worker.py` changes nothing until the process
 * restarts, which has bitten this project twice (DEVLOG 2026-08-18). A
 * restarted render worker drops what it was making; the job is back in line
 * by itself within half an hour (`reclaim_stale_jobs`). Drain (phase1268)
 * drops nothing. Stop is for keeps, and says it is meant.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { findManaged, isWorkerHost, runServiceAction } from '@/lib/worker-hub/host';
import { mayAsk } from '@/lib/worker-hub/services';
import { queueServiceAction, readHostStatus } from '@/lib/worker-hub/status';
import { WorkerServiceBody } from '@/lib/zod/worker-hub';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const parsed = WorkerServiceBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'bad request' },
      { status: 400 },
    );
  }
  const { action, ids } = parsed.data;
  if (!ids.every((id) => mayAsk(id, action))) {
    return NextResponse.json({ error: `not something to ${action}` }, { status: 400 });
  }

  try {
    // Off the Mac it is left in `host_commands`; the Mac runs it with its next
    // report, within half a minute. Only services its last report named can be
    // asked for.
    if (!isWorkerHost()) {
      const status = await readHostStatus();
      const known = new Set(
        (status?.report.processes ?? []).filter((p) => p.installed).map((p) => p.id),
      );
      if (!ids.every((id) => known.has(id))) {
        return NextResponse.json({ error: 'unknown agent' }, { status: 400 });
      }
      await queueServiceAction(action, ids, admin.user_id);
      return NextResponse.json({ ok: true, queued: true });
    }

    for (const id of ids) {
      const spec = await findManaged(id);
      if (!spec) return NextResponse.json({ error: 'unknown agent' }, { status: 400 });
      await runServiceAction(spec, action);
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : `${action} failed` },
      { status: 500 },
    );
  }
}
