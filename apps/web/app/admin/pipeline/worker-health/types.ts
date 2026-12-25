import type { ActivityEvent, SpendSnapshot } from '@/lib/worker-hub/activity';
import type { ProcessSnapshot, SystemSnapshot } from '@/lib/worker-hub/host';
import type { QueueSnapshot } from '@/lib/worker-hub/queues';
import type { HistoryBucket, HostTunnel } from '@/lib/worker-hub/report';
import type { ServiceAction } from '@/lib/worker-hub/services';
import type { HostAlertRow } from '@/lib/worker-hub/status';
import type { HostWatched } from '@/lib/worker-hub/watched';

export interface HostResponse {
  available: boolean;
  reason?: string;
  processes?: ProcessSnapshot[];
  system?: SystemSnapshot;
  /** Set when the readings are the Mac's last report, not taken now. */
  reportedAt?: string;
  tunnel?: HostTunnel;
  watched?: HostWatched | null;
  history?: HistoryBucket[];
  incidents?: HostAlertRow[];
}

export interface MetricsResponse {
  queues?: QueueSnapshot[];
  activity?: ActivityEvent[];
  spend?: SpendSnapshot;
  error?: string;
}

/** Asks the Mac for something, after a word of warning where one is due. */
export type Ask = (action: ServiceAction, processes: ProcessSnapshot[]) => void;
