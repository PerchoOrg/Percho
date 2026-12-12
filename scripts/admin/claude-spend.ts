/**
 * What the pipeline's Claude calls have spent (phase1009): total against the
 * cap, then by step. Reads the ledger `lib/ai/claude.ts` writes; the console's
 * balance stays the truth.
 *
 *   pnpm --filter @percho/web claude:spend
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { ledgerTotal } from '../../apps/web/lib/ai/claude';

const file =
  process.env.PERCHO_ANTHROPIC_LEDGER ??
  path.join(homedir(), '.config', 'percho', 'anthropic-ledger.jsonl');
const cap = Number(process.env.PERCHO_ANTHROPIC_CAP_USD ?? 330);
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';

const steps = new Map<string, { calls: number; failed: number; cost: number }>();
for (const line of text.split('\n')) {
  if (!line.trim()) continue;
  try {
    const e = JSON.parse(line) as { label?: string; ok?: boolean; cost?: number };
    const step = (e.label ?? '?').split(' ')[0] ?? '?';
    const s = steps.get(step) ?? { calls: 0, failed: 0, cost: 0 };
    s.calls++;
    if (!e.ok) s.failed++;
    s.cost += e.cost ?? 0;
    steps.set(step, s);
  } catch {
    // a half-written line
  }
}
console.log(`spent $${ledgerTotal(text).toFixed(2)} of the $${cap} cap — ${file}`);
for (const [step, s] of steps) {
  const each = s.calls ? s.cost / s.calls : 0;
  console.log(
    `  ${step}: ${s.calls} calls (${s.failed} failed), $${s.cost.toFixed(2)}, $${each.toFixed(3)} each`,
  );
}
