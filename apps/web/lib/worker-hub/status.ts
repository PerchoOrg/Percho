/**
 * The deployed page's side of the Mac's report (phase605): the last reading,
 * the day's history, what is wrong, and a restart left for the Mac to run.
 *
 * Service role, because the `host_*` tables have no policies — every caller
 * is an admin route that has already run `requireAdmin()`.
 */

import { createServiceClient } from '@/lib/supabase/server';
import {
  HOST_NAME,
  type HistoryBucket,
  type HostReport,
  type HostSample,
  bucketSamples,
} from './report';
import { parseHostReport } from './report-schema';
import type { ServiceAction } from './services';

export interface HostStatus {
  reportedAt: string;
  report: HostReport;
}

/** Null when the Mac has never reported, or the row is not a report. */
export async function readHostStatus(): Promise<HostStatus | null> {
  const { data, error } = await createServiceClient()
    .from('host_status')
    .select('reported_at, payload')
    .eq('host', HOST_NAME)
    .maybeSingle();
  if (error) throw new Error(`host status read failed: ${error.message}`);
  const report = data ? parseHostReport(data.payload) : null;
  return data && report ? { reportedAt: data.reported_at, report } : null;
}

/**
 * The last 24 hours in 96 quarter-hours. A sample is written every five
 * minutes, so a day is ~288 rows — under the 1000 a single read returns.
 */
export async function readHostHistory(now = Date.now()): Promise<HistoryBucket[]> {
  const { data, error } = await createServiceClient()
    .from('host_samples')
    .select('at, cpu_pct, mem_pct, disk_pct, agents_up, agents_total')
    .eq('host', HOST_NAME)
    .gte('at', new Date(now - 86_400_000).toISOString())
    .order('at', { ascending: true })
    .limit(1000);
  if (error) throw new Error(`host history read failed: ${error.message}`);
  return bucketSamples((data ?? []) as HostSample[], now);
}

export interface HostAlertRow {
  id: number;
  key: string;
  title: string;
  detail: string;
  openedAt: string;
  closedAt: string | null;
  emailed: boolean;
}

/** What is open, then what closed most recently — the email trail. */
export async function readHostAlerts(limit = 20): Promise<HostAlertRow[]> {
  const { data, error } = await createServiceClient()
    .from('host_alerts')
    .select('id, key, title, detail, opened_at, closed_at, opened_email_at')
    .eq('host', HOST_NAME)
    .order('opened_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(`host alerts read failed: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id,
    key: r.key,
    title: r.title,
    detail: r.detail,
    openedAt: r.opened_at,
    closedAt: r.closed_at,
    emailed: r.opened_email_at !== null,
  }));
}

/**
 * Leave something for the Mac to do to its services. It polls `host_commands`
 * with each report and runs what it finds — nothing reaches into the Mac from
 * outside. The targets are agent ids the caller has already matched against
 * the last report; the Mac checks them again against its own LaunchAgents.
 */
export async function queueServiceAction(
  action: ServiceAction,
  targets: string[],
  requestedBy: string,
): Promise<void> {
  const { error } = await createServiceClient()
    .from('host_commands')
    .insert(
      targets.map((target) => ({ host: HOST_NAME, action, target, requested_by: requestedBy })),
    );
  if (error) throw new Error(`could not be left for the Mac: ${error.message}`);
}
