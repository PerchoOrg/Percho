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
 * Through `codex app-server`, not `codex exec` (owner 2026-12-23: 「我是想在codex
 * 的ui 里看到这些调用的记录」): the Codex app lists the chats of a person's own
 * tools and leaves out what `exec` ran, kept or not.
 *
 * Node-only (child_process). `tour-steps/research.ts` imports it and calls it
 * on the Mac only; nothing on Vercel may call `runCodex`.
 */

import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const LEDGER_DIR = join(homedir(), '.config', 'percho');

/** Where every run is started: one empty folder, so the Codex app has them together. */
const RUNS_DIR = join(homedir(), 'Workspace', 'Percho-pipeline');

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
  /** The community or city it is for: with the label, the chat's name in the Codex app. */
  place?: string;
  /**
   * False for one run of hundreds: its chat is not kept, so it does not bury
   * the owner's own in the Codex app. The ledger has it all the same.
   */
  listed?: boolean;
  /** Path to the codex binary. Defaults to `$CODEX_BIN`, then `~/.local/bin/codex`, then `codex`. */
  bin?: string;
}

export interface CodexRunResult {
  /** The agent's final message — the JSON the prompt asked for, possibly fenced. */
  text: string;
  model: string;
  reasoning: string;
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

/** The chat's name in the Codex app: "Trilith · fact check". PURE. */
export function runName(label: string, place?: string): string {
  const job = label.replace(/ [0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/, '');
  return place ? `${place} · ${job}` : job;
}

/** What `codex app-server` says as a run goes: the parts read here. */
export interface CodexEvent {
  id?: number;
  method?: string;
  result?: unknown;
  error?: { message: string };
  params?: {
    item?: { type: string; text?: string };
    tokenUsage?: {
      total: { inputTokens: number; cachedInputTokens: number; outputTokens: number };
    };
    turn?: { status: string; error: { message: string } | null };
  };
}

/** The answer (its last message) and the two counters, from what was said. PURE. */
export function readRun(events: readonly CodexEvent[]): {
  text: string;
  searches: number;
  tokens: number | null;
} {
  const items = events.flatMap((e) =>
    e.method === 'item/completed' && e.params?.item ? [e.params.item] : [],
  );
  const used = events.findLast((e) => e.method === 'thread/tokenUsage/updated')?.params?.tokenUsage
    ?.total;
  return {
    text: (items.findLast((i) => i.type === 'agentMessage')?.text ?? '').trim(),
    searches: items.filter((i) => i.type === 'webSearch').length,
    // What `codex exec` counted: the part of the input read before is left out.
    tokens: used ? used.inputTokens - used.cachedInputTokens + used.outputTokens : null,
  };
}

/** One question to a `codex app-server` of its own, and everything it said until the end. */
async function converse(
  prompt: string,
  of: {
    bin: string;
    model: string;
    reasoning: string;
    search: boolean;
    name: string;
    listed: boolean;
    timeoutMs: number;
  },
): Promise<CodexEvent[]> {
  mkdirSync(RUNS_DIR, { recursive: true });
  const child = spawn(of.bin, ['app-server', '--disable', 'plugins', '--disable', 'apps'], {
    cwd: RUNS_DIR,
    env: planEnv(),
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const events: CodexEvent[] = [];
  let asked = 0;
  const waiting = new Map<number, (e: CodexEvent) => void>();
  const say = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
  const call = async <T>(method: string, params: object): Promise<T> => {
    const id = ++asked;
    const answer = await new Promise<CodexEvent>((resolve) => {
      waiting.set(id, resolve);
      say({ id, method, params });
    });
    if (answer.error) throw new Error(`codex: ${answer.error.message}`);
    return answer.result as T;
  };

  let timer: NodeJS.Timeout | undefined;
  const stopped = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`codex timed out after ${Math.round(of.timeoutMs / 1000)}s`)),
      of.timeoutMs,
    );
    child.on('error', reject);
    child.stdin.on('error', reject);
    child.on('close', (code) => reject(new Error(`codex closed before it answered (${code})`)));
  });
  const ended = new Promise<void>((resolve, reject) => {
    createInterface({ input: child.stdout }).on('line', (line) => {
      const event = JSON.parse(line) as CodexEvent;
      if (event.id !== undefined && !event.method) {
        waiting.get(event.id)?.(event);
        return;
      }
      events.push(event);
      if (event.method !== 'turn/completed') return;
      const turn = event.params?.turn;
      if (turn?.status === 'completed') resolve();
      else reject(new Error(`codex: ${turn?.error?.message ?? turn?.status}`));
    });
  });
  const ask = async () => {
    await call('initialize', {
      clientInfo: { name: 'percho', title: 'Percho pipeline', version: '1' },
    });
    say({ method: 'initialized' });
    // Not the owner's own tools: they are for his chats, and read-only does not bind them.
    const { config } = await call<{ config: { mcp_servers?: Record<string, unknown> } }>(
      'config/read',
      { includeLayers: false },
    );
    const off = Object.keys(config.mcp_servers ?? {}).map((name) => [name, { enabled: false }]);
    const { thread } = await call<{ thread: { id: string } }>('thread/start', {
      model: of.model,
      cwd: RUNS_DIR,
      sandbox: 'read-only',
      approvalPolicy: 'never',
      ephemeral: !of.listed,
      config: {
        web_search: of.search ? 'live' : 'disabled',
        model_reasoning_effort: of.reasoning,
        mcp_servers: Object.fromEntries(off),
        notify: [],
      },
    });
    // A chat that is not kept has no name to give.
    if (of.listed) await call('thread/name/set', { threadId: thread.id, name: of.name });
    await call('turn/start', {
      threadId: thread.id,
      input: [{ type: 'text', text: prompt, text_elements: [] }],
    });
  };
  try {
    await Promise.race([Promise.all([ask(), ended]), stopped]);
    return events;
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}

/** One window of the plan's allowance. */
export interface CodexLimitWindow {
  usedPercent: number;
  /** 300 for five hours, 10080 for a week. */
  windowDurationMins: number | null;
  /** Unix seconds. */
  resetsAt: number | null;
}

export interface CodexLimits {
  /**
   * The plan's shorter window, or its only one: five hours and then the week
   * on Plus; the week alone, and no `secondary`, on the plan above it
   * (read 2026-12-23, phase1193).
   */
  primary: CodexLimitWindow | null;
  secondary: CodexLimitWindow | null;
  /** False when the plan says no more ordinary use. */
  allowed: boolean | null;
}

/**
 * How much of the plan's two windows is used, asked of a `codex app-server`
 * (phase1189). No model is called: it costs none of what it reports.
 */
export async function readCodexLimits(bin?: string): Promise<CodexLimits> {
  const child = spawn(codexBin(bin), ['app-server', '--disable', 'plugins', '--disable', 'apps'], {
    env: planEnv(),
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const say = (message: object) => child.stdin.write(`${JSON.stringify(message)}\n`);
  let timer: NodeJS.Timeout | undefined;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('codex did not report its limits in 30s')), 30_000);
      child.on('error', reject);
      child.stdin.on('error', reject);
      child.on('close', (code) => reject(new Error(`codex closed before it answered (${code})`)));
      createInterface({ input: child.stdout }).on('line', (line) => {
        const event = JSON.parse(line) as CodexEvent;
        if (event.error) reject(new Error(`codex: ${event.error.message}`));
        else if (event.id === 1) {
          say({ method: 'initialized' });
          say({ id: 2, method: 'account/rateLimits/read' });
        } else if (event.id === 2) {
          const read = event.result as {
            ordinaryUsageAllowed: boolean | null;
            rateLimits: Pick<CodexLimits, 'primary' | 'secondary'>;
          };
          resolve({
            primary: read.rateLimits.primary,
            secondary: read.rateLimits.secondary,
            allowed: read.ordinaryUsageAllowed,
          });
        }
      });
      say({
        id: 1,
        method: 'initialize',
        params: { clientInfo: { name: 'percho', title: 'Percho pipeline', version: '1' } },
      });
    });
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}

export async function runCodex(
  prompt: string,
  opts: CodexRunOptions = {},
): Promise<CodexRunResult> {
  const model = opts.model ?? DEFAULT_CODEX_MODEL;
  const reasoning = opts.reasoning ?? DEFAULT_CODEX_REASONING;
  const timeoutMs = opts.timeoutMs ?? 15 * 60 * 1000;
  const label = opts.label ?? 'codex';
  const started = Date.now();
  try {
    const { text, searches, tokens } = readRun(
      await converse(prompt, {
        bin: codexBin(opts.bin),
        model,
        reasoning,
        search: opts.search !== false,
        name: runName(label, opts.place),
        listed: opts.listed !== false,
        timeoutMs,
      }),
    );
    if (!text) throw new Error('codex gave no final message');
    const seconds = Math.round((Date.now() - started) / 1000);
    record({ label, model, reasoning, ok: true, searches, tokens, seconds });
    return { text, model, reasoning, searches, tokens, seconds };
  } catch (err) {
    record({
      label,
      model,
      reasoning,
      ok: false,
      seconds: Math.round((Date.now() - started) / 1000),
      error: (err as Error).message.slice(-300),
    });
    throw err;
  }
}
