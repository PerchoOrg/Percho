/**
 * Run one research prompt through the local Codex CLI.
 *
 * Why Codex and not an API: the owner's call (2026-08-29). The job needs a
 * model that will actually search the web thirty-odd times for one address
 * and cite what it opened; Codex with live web search did that better than
 * the Gemini models on this account, and it bills to the existing
 * subscription rather than per call. The cost of that choice is that this is
 * a local subprocess on the Mac mini — it cannot run on Vercel, and it never
 * needs to: research is an offline job, never a request path.
 *
 * Node-only (child_process). `tour-steps/research.ts` imports it and calls it
 * on the Mac only; nothing on Vercel may call `runCodex`.
 */

import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const LEDGER_DIR = join(homedir(), '.config', 'percho');

export interface CodexRunOptions {
  /** Codex model slug. */
  model?: string;
  /** `model_reasoning_effort` — the research quality knob. */
  reasoning?: 'low' | 'medium' | 'high';
  timeoutMs?: number;
  /** False for a job that writes from what it is given: no web search. */
  search?: boolean;
  /** Names the step in the ledger (`~/.config/percho/codex-ledger.jsonl`). */
  label?: string;
  /** Path to the codex binary. Defaults to `$CODEX_BIN`, then `~/.local/bin/codex`, then `codex`. */
  bin?: string;
}

export interface CodexRunResult {
  /** The agent's final message — the JSON the prompt asked for, possibly fenced. */
  text: string;
  model: string;
  reasoning: string;
  /** Parsed from the CLI's progress output; 0 when the CLI printed none. */
  searches: number;
  tokens: number | null;
  seconds: number;
}

export const DEFAULT_CODEX_MODEL = 'gpt-5.6-sol';
export const DEFAULT_CODEX_REASONING = 'medium';

/**
 * Community research (phase1139): the owner's pick of six models on
 * `/demos/research-models-v1`, 2026-12-22. And, since phase1146, the narration
 * (「可以」 the same day): it was Neon's.
 */
export const RESEARCH_CODEX_MODEL = 'gpt-6.3-astra';

/** True when a step's model setting names a Codex model. PURE. */
export function isCodexModel(model: string | undefined): model is string {
  return Boolean(model?.startsWith('gpt-'));
}

/**
 * What the CLI is started with: enough to find itself and its sign-in, and no
 * key. An `OPENAI_API_KEY` in the shell would bill the API, not the plan.
 */
function planEnv(): NodeJS.ProcessEnv {
  const { HOME, USER, PATH, TMPDIR, NODE_ENV } = process.env;
  return { HOME, USER, PATH, TMPDIR, NODE_ENV };
}

/** One line a run. The plan has no price; what is kept is how much was asked of it. */
function record(entry: Record<string, unknown>) {
  try {
    mkdirSync(LEDGER_DIR, { recursive: true });
    appendFileSync(
      join(LEDGER_DIR, 'codex-ledger.jsonl'),
      `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`,
    );
  } catch (err) {
    console.warn('[codex] ledger not written:', (err as Error).message);
  }
}

function codexBin(explicit?: string): string {
  if (explicit) return explicit;
  if (process.env.CODEX_BIN) return process.env.CODEX_BIN;
  return process.env.HOME ? join(process.env.HOME, '.local', 'bin', 'codex') : 'codex';
}

/**
 * Pure: why a run failed. The CLI prints the prompt and every search to the
 * same stream, so its own last `ERROR:` line is the reason and the tail is not.
 */
export function codexError(stderr: string): string {
  const said = stderr.match(/^ERROR: .+$/gm)?.at(-1);
  return said ? said.slice('ERROR: '.length) : stderr.slice(-800);
}

/** Pure: pull the two counters the CLI prints to stderr. */
export function parseCodexStderr(stderr: string): { searches: number; tokens: number | null } {
  const searches = (stderr.match(/^web search:/gm) ?? []).length;
  const m = stderr.match(/tokens used\s*\n\s*([\d,]+)/);
  const tokens = m?.[1] ? Number(m[1].replace(/,/g, '')) : null;
  return { searches, tokens: tokens !== null && Number.isFinite(tokens) ? tokens : null };
}

export async function runCodex(
  prompt: string,
  opts: CodexRunOptions = {},
): Promise<CodexRunResult> {
  const model = opts.model ?? DEFAULT_CODEX_MODEL;
  const reasoning = opts.reasoning ?? DEFAULT_CODEX_REASONING;
  const timeoutMs = opts.timeoutMs ?? 15 * 60 * 1000;
  // Ephemeral + read-only + its own empty cwd: the agent can search but has
  // nothing to read or write on this machine, and leaves no session behind.
  const dir = await mkdtemp(join(tmpdir(), 'percho-insights-'));
  const outFile = join(dir, 'last-message.txt');
  const args = [
    'exec',
    '--skip-git-repo-check',
    // Not the owner's own config: its tools and default model are for his sessions.
    '--ignore-user-config',
    '--ephemeral',
    '-s',
    'read-only',
    '-c',
    `web_search="${opts.search === false ? 'disabled' : 'live'}"`,
    '-c',
    `model_reasoning_effort="${reasoning}"`,
    '-m',
    model,
    '-o',
    outFile,
    '-',
  ];
  const started = Date.now();
  try {
    const stderr = await new Promise<string>((resolve, reject) => {
      const child = spawn(codexBin(opts.bin), args, {
        cwd: dir,
        env: planEnv(),
        stdio: ['pipe', 'ignore', 'pipe'],
      });
      let err = '';
      child.stderr.on('data', (d: Buffer) => {
        err += d.toString();
      });
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`codex exec timed out after ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(err);
        else reject(new Error(`codex: ${codexError(err)}`));
      });
      child.stdin.end(prompt);
    });
    const text = (await readFile(outFile, 'utf8')).trim();
    if (!text) throw new Error('codex exec produced no final message');
    const { searches, tokens } = parseCodexStderr(stderr);
    const seconds = Math.round((Date.now() - started) / 1000);
    record({ label: opts.label ?? 'codex', model, reasoning, ok: true, searches, tokens, seconds });
    return { text, model, reasoning, searches, tokens, seconds };
  } catch (err) {
    record({
      label: opts.label ?? 'codex',
      model,
      reasoning,
      ok: false,
      seconds: Math.round((Date.now() - started) / 1000),
      error: (err as Error).message.slice(-300),
    });
    throw err;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
