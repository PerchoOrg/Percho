/**
 * Reading a `host_status` row back into a `HostReport`.
 *
 * Apart from `report.ts` so that the page, which imports that file for its
 * types and its arithmetic, does not carry zod to the browser.
 */

import { z } from 'zod';
import type { HostReport } from './report';

/**
 * The shape is checked only as far as the page needs to not fall over: this is
 * a row our own script wrote with the service role, not input from outside.
 */
const reportSchema = z.object({
  processes: z.array(z.object({ id: z.string(), name: z.string() }).passthrough()),
  // `cpuPct` defaults so a report written before phase1088 (load, no CPU) still reads.
  system: z
    .object({ hostname: z.string(), cpuPct: z.number().nullable().default(null) })
    .passthrough(),
  logs: z.record(z.array(z.string())).default({}),
  tunnel: z
    .object({ running: z.boolean(), url: z.string().nullable() })
    .default({ running: false, url: null }),
  problems: z
    .array(z.object({ key: z.string(), title: z.string(), detail: z.string(), since: z.string() }))
    .default([]),
  watched: z
    .object({
      at: z.string(),
      stream: z.object({ usedMin: z.number(), limitMin: z.number() }).nullable(),
      codex: z.object({ usedPct: z.number(), resetsAt: z.string().nullable() }).nullable(),
      db: z.object({ usedBytes: z.number(), totalBytes: z.number() }).nullable(),
      files: z.object({ bytes: z.number() }).nullable(),
      // A report from before phase1276 counted them against a limit that was not so.
      voice: z.object({ made: z.number(), spent: z.number() }).nullable().catch(null),
      homes: z
        .object({
          live: z.number(),
          syncedAt: z.string().nullable(),
          new24h: z.number(),
          new48h: z.number(),
        })
        .nullable(),
    })
    .nullable()
    .default(null),
});

export function parseHostReport(payload: unknown): HostReport | null {
  const parsed = reportSchema.safeParse(payload);
  return parsed.success ? (parsed.data as unknown as HostReport) : null;
}
