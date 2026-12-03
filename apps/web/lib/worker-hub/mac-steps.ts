/**
 * The film steps that run on the Mac at the admin page's asking (phase614).
 *
 * `listings` and `explore` are `pnpm tour` steps with no route: one reads the
 * FMLS feed with a token only the Mac holds, the other runs ten minutes and
 * writes the checkout's data files. The page leaves a `host_commands` row and
 * the Mac's reporter runs the command (`scripts/admin/mac-report.ts`). This
 * file is the shape both sides agree on, and reading a row back as a state.
 */

import { z } from 'zod';

export const MAC_STEPS = ['listings', 'explore'] as const;
export type MacStep = (typeof MAC_STEPS)[number];

export function isMacStep(s: string): s is MacStep {
  return (MAC_STEPS as readonly string[]).includes(s);
}

/**
 * What the Mac is told. Checked on the Mac too, before any of it reaches a
 * command line: a slug is letters, digits and hyphens, a run is a uuid.
 */
export const macStepArgs = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,80}$/),
  runId: z.string().uuid(),
  communityId: z.string().uuid(),
});
export type MacStepArgs = z.infer<typeof macStepArgs>;

export const macStepBody = z.object({
  step: z.enum(MAC_STEPS),
  runId: z.string().uuid(),
});

export interface MacStepRow {
  target: string;
  requested_at: string;
  started_at: string | null;
  done_at: string | null;
  ok: boolean | null;
  message: string | null;
}

export type MacStepState = 'waiting' | 'running' | 'done' | 'failed';

export interface MacStepStatus {
  state: MacStepState;
  /** When it last changed. */
  at: string;
  message: string | null;
}

/** The newest row per step, as the strip shows it. Rows arrive newest first. */
export function macStepStatuses(
  rows: readonly MacStepRow[],
): Partial<Record<MacStep, MacStepStatus>> {
  const out: Partial<Record<MacStep, MacStepStatus>> = {};
  for (const r of rows) {
    if (!isMacStep(r.target) || out[r.target]) continue;
    out[r.target] = r.done_at
      ? { state: r.ok ? 'done' : 'failed', at: r.done_at, message: r.message }
      : r.started_at
        ? { state: 'running', at: r.started_at, message: null }
        : { state: 'waiting', at: r.requested_at, message: null };
  }
  return out;
}
