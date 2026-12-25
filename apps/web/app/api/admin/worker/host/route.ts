/**
 * GET /api/admin/worker/host — launchd agents + machine health.
 *
 * On the Mac the readings are taken now. Anywhere else — percho.co — they are
 * the Mac's own last report (`host_status`, written twice a minute by
 * `scripts/admin/mac-report.ts`), returned with `reportedAt` so the page can
 * say how old they are and raise the alarm when they stop coming. Until
 * phase605 this answered `{ available: false }` off the Mac, which is where
 * the page is actually opened.
 */

import { requireAdmin } from '@/lib/auth/require-admin';
import { isWorkerHost, loadProcesses, loadSystem } from '@/lib/worker-hub/host';
import { readHostAlerts, readHostHistory, readHostStatus } from '@/lib/worker-hub/status';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  try {
    if (isWorkerHost()) {
      const [processes, system] = await Promise.all([loadProcesses(), loadSystem()]);
      return NextResponse.json({
        available: true,
        processes,
        system,
        at: new Date().toISOString(),
      });
    }

    const [status, history, incidents] = await Promise.all([
      readHostStatus(),
      readHostHistory(),
      readHostAlerts(),
    ]);
    if (!status) {
      return NextResponse.json({
        available: false,
        reason: 'The Mac mini has not reported yet — com.percho.mac-report is not running on it.',
      });
    }
    return NextResponse.json({
      available: true,
      processes: status.report.processes,
      system: status.report.system,
      tunnel: status.report.tunnel,
      watched: status.report.watched,
      reportedAt: status.reportedAt,
      history,
      incidents,
      at: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json(
      { available: false, reason: e instanceof Error ? e.message : 'host read failed' },
      { status: 500 },
    );
  }
}
