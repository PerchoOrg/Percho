/**
 * What the pipeline's Gemini calls have used (phase1025), by step and model:
 * calls, tokens, and dollars where the model's list price is known
 * (`lib/ai/prices.ts`). Reads the ledger `lib/ai/gemini.ts` writes on this
 * Mac — calls made on Vercel, by the Python worker, and searches are not in
 * it; Google's console stays the truth.
 *
 *   pnpm --filter @percho/web gemini:spend [--since 2026-12-13]
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const file =
  process.env.PERCHO_GEMINI_LEDGER ??
  path.join(homedir(), '.config', 'percho', 'gemini-ledger.jsonl');
const sinceAt = process.argv.indexOf('--since');
const since = sinceAt >= 0 ? (process.argv[sinceAt + 1] ?? '') : '';
const text = existsSync(file) ? readFileSync(file, 'utf8') : '';

interface Row {
  calls: number;
  failed: number;
  tokens: number;
  cost: number;
  unpriced: number;
}
const rows = new Map<string, Row>();
for (const line of text.split('\n')) {
  if (!line.trim()) continue;
  try {
    const e = JSON.parse(line) as {
      at?: string;
      label?: string;
      model?: string;
      ok?: boolean;
      cost?: number;
      input?: number;
      output?: number;
      thinking?: number;
    };
    if (since && (e.at ?? '') < since) continue;
    const key = `${(e.label ?? '?').split(' ')[0]} · ${e.model ?? '?'}`;
    const r = rows.get(key) ?? { calls: 0, failed: 0, tokens: 0, cost: 0, unpriced: 0 };
    r.calls++;
    if (!e.ok) r.failed++;
    r.tokens += (e.input ?? 0) + (e.output ?? 0) + (e.thinking ?? 0);
    if (e.cost === undefined && e.ok) r.unpriced++;
    r.cost += e.cost ?? 0;
    rows.set(key, r);
  } catch {
    // a half-written line
  }
}
const total = [...rows.values()].reduce((sum, r) => sum + r.cost, 0);
console.log(`$${total.toFixed(2)} at list price${since ? ` since ${since}` : ''} — ${file}`);
for (const [key, r] of [...rows].sort(
  (a, b) => b[1].cost - a[1].cost || b[1].tokens - a[1].tokens,
)) {
  const note = r.unpriced ? ` (${r.unpriced} calls on a model with no price here)` : '';
  console.log(
    `  ${key}: ${r.calls} calls (${r.failed} failed), ${Math.round(r.tokens / 1000)}k tokens, $${r.cost.toFixed(2)}${note}`,
  );
}
