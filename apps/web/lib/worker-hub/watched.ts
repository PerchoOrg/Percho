/**
 * What may run out or go quiet without anything crashing (phase1268; owner
 * 2026-12-25: 「还有别的需要monitor的吗？」, then 「加」): room for films and
 * files, the week of the Codex plan, the day's voices, the homes for sale.
 * The Mac's reporter reads them, less often than the rest; the rules for what
 * is worth saying are here. PURE.
 */
import type { Alert, AlertLevel } from './alerts';

export interface HostWatched {
  at: string;
  /** Minutes of video on Cloudflare Stream. */
  stream: { usedMin: number; limitMin: number } | null;
  /** The Codex plan's week. */
  codex: { usedPct: number; resetsAt: string | null } | null;
  /** The disk the database lives on. */
  db: { usedBytes: number; totalBytes: number } | null;
  /** Everything in Supabase's file storage. */
  files: { bytes: number } | null;
  /** Voice requests this Mac made since the day's quota began. */
  voice: { used: number; limit: number } | null;
  /** Homes for sale from FMLS. */
  homes: { live: number; syncedAt: string | null; new24h: number; new48h: number } | null;
}

/** File storage the Pro plan includes, and what a gigabyte past it costs a month. */
export const FILES_INCLUDED_GB = 100;
const FILES_USD_PER_GB = 0.0213;
/** Google's own: 100 requests a day of each voice model, three models deep (`TTS_MODELS` in worker.py). */
const VOICE_A_MODEL = 100;
const VOICE_MODELS = 3;
/** The refresh runs every six hours; two missed and an hour's grace. */
const HOMES_STALE_SEC = 13 * 3600;
const WARN_PCT = 85;
const ERROR_PCT = 96;

export const pctOf = (used: number, of: number): number => (of > 0 ? (used / of) * 100 : 0);
export const gb = (bytes: number): number => bytes / 1e9;

/** Google's day for a quota begins at midnight in California. */
const PACIFIC = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' });

/**
 * The day's voices from the workers' own record of each request
 * (`~/.config/percho/tts-ledger.jsonl`). A model that answered "daily quota
 * spent" counts as spent, whoever used it up.
 */
export function voicesToday(ledger: string, now: number): { used: number; limit: number } {
  const today = PACIFIC.format(new Date(now));
  const made = new Map<string, number>();
  const spent = new Set<string>();
  for (const line of ledger.split('\n')) {
    let row: { at?: unknown; model?: unknown; status?: unknown; spent?: unknown };
    try {
      row = JSON.parse(line);
    } catch {
      continue;
    }
    if (typeof row?.at !== 'string' || typeof row.model !== 'string') continue;
    if (Number.isNaN(Date.parse(row.at)) || PACIFIC.format(new Date(row.at)) !== today) continue;
    if (row.spent === true) spent.add(row.model);
    else if (row.status === 200) made.set(row.model, (made.get(row.model) ?? 0) + 1);
  }
  const models = new Set([...made.keys(), ...spent]);
  let used = 0;
  for (const m of models)
    used += spent.has(m) ? VOICE_A_MODEL : Math.min(VOICE_A_MODEL, made.get(m) ?? 0);
  return { used, limit: VOICE_A_MODEL * VOICE_MODELS };
}

/** The database's data disk, off Supabase's metrics page (Prometheus text). */
export function parseDbDisk(metrics: string): HostWatched['db'] {
  const read = (name: string): number | null => {
    const line = metrics
      .split('\n')
      .find((l) => l.startsWith(`${name}{`) && l.includes('mountpoint="/data"'));
    const value = Number(line?.slice(line.lastIndexOf('}') + 1).trim());
    return line && Number.isFinite(value) ? value : null;
  };
  const total = read('node_filesystem_size_bytes');
  const free = read('node_filesystem_avail_bytes');
  return total !== null && free !== null ? { usedBytes: total - free, totalBytes: total } : null;
}

export function watchedAlerts(w: HostWatched, now: number): Alert[] {
  const out: Alert[] = [];
  const say = (level: AlertLevel, code: string, title: string, detail: string) =>
    out.push({ scope: { kind: 'system' }, level, code, title, detail });
  const near = (pct: number): AlertLevel | null =>
    pct >= ERROR_PCT ? 'error' : pct >= WARN_PCT ? 'warn' : null;

  if (w.stream) {
    const pct = pctOf(w.stream.usedMin, w.stream.limitMin);
    const level = near(pct);
    if (level)
      say(
        level,
        'stream',
        `Video storage ${pct.toFixed(0)}% full`,
        `${Math.round(w.stream.usedMin)} of ${w.stream.limitMin} minutes on Cloudflare Stream. When it is full a finished film cannot be uploaded. Buy more minutes there, or remove cuts nothing plays under Storage below.`,
      );
  }
  if (w.db) {
    const pct = pctOf(w.db.usedBytes, w.db.totalBytes);
    const level = near(pct);
    if (level)
      say(
        level,
        'db-disk',
        `Database disk ${pct.toFixed(0)}% full`,
        'Supabase makes the disk bigger by itself as it fills, and bills for it; full, the app cannot save anything. Look at the project’s disk on Supabase.',
      );
  }
  if (w.files) {
    const size = gb(w.files.bytes);
    if (size >= FILES_INCLUDED_GB)
      say(
        'warn',
        'files',
        `File storage is ${size.toFixed(0)} GB; the plan includes ${FILES_INCLUDED_GB}`,
        `What is past it costs about $${((size - FILES_INCLUDED_GB) * FILES_USD_PER_GB).toFixed(2)} a month. Do not turn Supabase’s spend cap on while it is over: with the cap on, passing a quota can stop the whole project, as on December 10.`,
      );
  }
  if (w.codex && w.codex.usedPct >= 100)
    say(
      'warn',
      'codex',
      'The Codex week is used up',
      `Research, film scripts and translations wait until it starts again${w.codex.resetsAt ? ` on ${w.codex.resetsAt.slice(0, 10)}` : ''}. Films already passed on Review are still made.`,
    );
  if (w.voice && pctOf(w.voice.used, w.voice.limit) >= WARN_PCT)
    say(
      'warn',
      'voice',
      `${w.voice.used} of the day’s ${w.voice.limit} voices are used`,
      'Google allows no more until midnight in California. A film with new lines fails after that and can be tried again on Review the next day; lines voiced before cost nothing.',
    );
  if (w.homes) {
    const { syncedAt, new48h } = w.homes;
    const since = syncedAt ? (now - Date.parse(syncedAt)) / 1000 : null;
    if (since !== null && since > HOMES_STALE_SEC)
      say(
        'error',
        'homes-stale',
        `Homes for sale were last updated ${Math.round(since / 3600)} hours ago`,
        'It should happen every six hours. Press "Run now" beside FMLS refresh; if the time does not move, its log says why.',
      );
    else if (new48h === 0)
      say(
        'warn',
        'homes-none-new',
        'No new home for sale in two days',
        'The refresh runs, and brings none. A holiday can do that; if it lasts, the feed or our access to it needs a look.',
      );
  }
  return out;
}
