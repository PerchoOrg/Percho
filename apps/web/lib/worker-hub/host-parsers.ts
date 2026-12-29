/**
 * Pure parsers for the command output the worker hub reads off the host.
 *
 * Separated from `host.ts` so they are testable without a Mac, a running
 * worker, or `child_process`. Everything here takes a string and returns data;
 * nothing here spawns anything.
 */

/** One row of `launchctl list`: PID, last exit status, label. */
export interface LaunchdEntry {
  /** Null when the job is loaded but not running. */
  pid: number | null;
  /** Exit status of the last run. Non-zero after a crash; 0 after a clean stop. */
  lastExitCode: number | null;
}

export function parseLaunchctlList(text: string, label: string): LaunchdEntry | null {
  for (const line of text.split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 3 || parts[2] !== label) continue;
    const pid = parts[0] === '-' ? null : Number(parts[0]);
    const status = parts[1] === '-' ? null : Number(parts[1]);
    return {
      pid: pid !== null && Number.isFinite(pid) ? pid : null,
      lastExitCode: status !== null && Number.isFinite(status) ? status : null,
    };
  }
  return null;
}

export interface PsRow {
  cpuPct: number;
  rssBytes: number;
  uptimeSec: number;
}

/** `[[DD-]HH:]MM:SS` as printed by `ps -o etime`. */
export function parseEtime(raw: string): number {
  const trimmed = raw.trim();
  const [days, rest] = trimmed.includes('-')
    ? [Number(trimmed.split('-')[0]), trimmed.split('-')[1] ?? '']
    : [0, trimmed];
  const parts = rest.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  const [h, m, s] =
    parts.length === 3
      ? [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
      : [0, parts[0] ?? 0, parts[1] ?? 0];
  return days * 86_400 + h * 3600 + m * 60 + s;
}

/** `ps -o pid=,%cpu=,rss=,etime=` — RSS is in KB on macOS. */
export function parsePsTable(text: string): Map<number, PsRow> {
  const out = new Map<number, PsRow>();
  for (const line of text.split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 4) continue;
    const pid = Number(parts[0]);
    const cpu = Number(parts[1]);
    const rssKb = Number(parts[2]);
    if (!Number.isFinite(pid) || !Number.isFinite(cpu) || !Number.isFinite(rssKb)) continue;
    out.set(pid, {
      cpuPct: cpu,
      rssBytes: rssKb * 1024,
      uptimeSec: parseEtime(parts[3] ?? ''),
    });
  }
  return out;
}

export interface MemorySnapshot {
  totalBytes: number;
  /** Free + inactive + speculative + purgeable — what a render can actually take. */
  availableBytes: number;
  usedPct: number;
}

/**
 * `vm_stat`. Node's `os.freemem()` on macOS counts only genuinely free pages
 * and reads near-zero on a healthy machine, which would light this panel red
 * permanently. Inactive and purgeable pages are reclaimable, so they count as
 * available — the same definition Activity Monitor uses.
 */
export function parseVmStat(text: string, totalBytes: number): MemorySnapshot | null {
  const pageSizeMatch = text.match(/page size of (\d+) bytes/);
  if (!pageSizeMatch?.[1]) return null;
  const pageSize = Number(pageSizeMatch[1]);

  const pages = (name: string): number => {
    const m = text.match(new RegExp(`Pages ${name}:\\s+(\\d+)`));
    return m?.[1] ? Number(m[1]) : 0;
  };

  const available =
    (pages('free') + pages('inactive') + pages('speculative') + pages('purgeable')) * pageSize;
  if (!Number.isFinite(available) || totalBytes <= 0) return null;

  return {
    totalBytes,
    availableBytes: available,
    usedPct: Math.max(0, Math.min(100, ((totalBytes - available) / totalBytes) * 100)),
  };
}

/** One core's tick counters, as `os.cpus()[i].times` gives them. */
export interface CpuTimes {
  user: number;
  nice: number;
  sys: number;
  idle: number;
  irq: number;
}

/**
 * Share of the whole machine busy between two `os.cpus()` readings, 0–100 —
 * what Activity Monitor calls CPU and `top` prints as 100 − idle. Null when
 * the readings don't line up or no time passed.
 */
export function cpuBusyPct(before: readonly CpuTimes[], after: readonly CpuTimes[]): number | null {
  if (before.length === 0 || before.length !== after.length) return null;
  let busy = 0;
  let total = 0;
  for (let i = 0; i < after.length; i++) {
    const a = before[i];
    const b = after[i];
    if (!a || !b) return null;
    const idle = b.idle - a.idle;
    const all = b.user - a.user + (b.nice - a.nice) + (b.sys - a.sys) + (b.irq - a.irq) + idle;
    total += all;
    busy += all - idle;
  }
  if (total <= 0) return null;
  return Math.max(0, Math.min(100, (busy / total) * 100));
}

export interface DiskSnapshot {
  totalBytes: number;
  freeBytes: number;
  usedPct: number;
  /** What can be written this minute, where macOS has yet to give the rest of `freeBytes` back (phase1299). */
  nowBytes?: number;
}

/** `df -k <path>` — second line, 1K blocks. */
export function parseDf(text: string): DiskSnapshot | null {
  const line = text.trim().split('\n')[1];
  if (!line) return null;
  const parts = line.trim().split(/\s+/);
  const total = Number(parts[1]);
  const avail = Number(parts[3]);
  if (!Number.isFinite(total) || !Number.isFinite(avail) || total <= 0) return null;
  return {
    totalBytes: total * 1024,
    freeBytes: avail * 1024,
    usedPct: ((total - avail) / total) * 100,
  };
}

/**
 * The disk by what can really still be written (phase1268.2). `df` counts as
 * used what macOS holds on to and gives back when it is wanted — on this Mac
 * up to 190 GB of files long deleted — so it climbed to 98% most days, wrote
 * "Disk 98% full" to the owner, and fell to 63% by itself minutes later.
 * `available` is macOS's own figure for that
 * (`volumeAvailableCapacityForImportantUsage`); without it, `df`'s stands.
 *
 * It gives them back late, though: on 2026-12-25 writes failed for want of
 * room while this read 62%. So what `df` has free stays beside it, `nowBytes`.
 */
export function withReclaimable(disk: DiskSnapshot, available: string | null): DiskSnapshot {
  const free = Number(available?.trim());
  if (!available?.trim() || !Number.isFinite(free) || free <= disk.freeBytes) return disk;
  const freeBytes = Math.min(free, disk.totalBytes);
  return {
    ...disk,
    freeBytes,
    usedPct: ((disk.totalBytes - freeBytes) / disk.totalBytes) * 100,
    nowBytes: disk.freeBytes,
  };
}

export interface LogLine {
  n: number;
  text: string;
  level: 'error' | 'warn' | 'info';
  /** ISO timestamp when the line carries one. */
  ts: string | null;
}

/**
 * ffmpeg writes its progress to stderr, which launchd folds into the same
 * file as the worker's own output. It is ~99% of the render log by volume and
 * carries no state, so the viewer hides it by default rather than making the
 * owner scroll past `frame= 2736 fps=877 …` to find `[assembly …] ready`.
 */
const NOISE_PATTERNS: RegExp[] = [
  /^\s*frame=\s*\d/,
  /^\s*size=\s*\d/,
  /^\[out#/,
  /^\s*(Stream|Metadata|Duration|Input|Output|encoder|handler_name|major_brand|minor_version|compatible_brands|creation_time|vendor_id)\b/,
  /^\s*(built with|configuration:|lib(av|sw|postproc)\w*\s+\d)/,
  /^ffmpeg version /,
  /^\[(aac|libx264|mp4|swscaler|Parsed_)/,
  /^\s*Press \[q\]/,
  /^\s*$/,
];

export function isNoise(line: string): boolean {
  return NOISE_PATTERNS.some((re) => re.test(line));
}

const ERROR_RE = /\b(error|exception|traceback|failed|fatal|refused|denied)\b/i;
const WARN_RE = /\b(warn|warning|retry|retrying|skip(ped)?|stall)\b/i;
const TS_RE = /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)/;

export function classify(line: string): 'error' | 'warn' | 'info' {
  if (ERROR_RE.test(line)) return 'error';
  if (WARN_RE.test(line)) return 'warn';
  return 'info';
}

export interface ParseLogOptions {
  /** Case-insensitive substring filter. */
  query?: string;
  /** Drop ffmpeg progress spam. On by default. */
  hideNoise?: boolean;
  /** Keep only the last N matching lines. */
  limit?: number;
}

/**
 * Turn a raw tail into displayable lines, newest last. The first line of a
 * mid-file tail is usually a fragment, so it is dropped when the chunk did not
 * start at byte 0.
 */
export function parseLogChunk(
  raw: string,
  opts: ParseLogOptions & { partialFirstLine?: boolean } = {},
): LogLine[] {
  const { query, hideNoise = true, limit = 300, partialFirstLine = false } = opts;
  const q = query?.trim().toLowerCase();

  const lines = raw.split('\n');
  if (partialFirstLine) lines.shift();

  const kept: LogLine[] = [];
  for (const text of lines) {
    if (hideNoise && isNoise(text)) continue;
    if (q && !text.toLowerCase().includes(q)) continue;
    kept.push({
      n: 0,
      text: text.length > 2000 ? `${text.slice(0, 2000)}…` : text,
      level: classify(text),
      ts: text.match(TS_RE)?.[1] ?? null,
    });
  }

  return kept.slice(-limit).map((l, i) => ({ ...l, n: i + 1 }));
}

/* ------------------------------------------------------------ launchd agents */

/** Every agent of ours on the Mac carries this prefix; nothing else is touched. */
export const AGENT_PREFIX = 'com.percho.';

/**
 * `com.percho.render-worker-cpu-2` → `render-worker-cpu-2`. Null for a label
 * that is not ours or has a character an id never has — the id is what reaches
 * `launchctl`, so it is held to letters, digits and hyphens.
 */
export function agentIdFromLabel(label: string): string | null {
  if (!label.startsWith(AGENT_PREFIX)) return null;
  const id = label.slice(AGENT_PREFIX.length);
  return /^[a-z0-9][a-z0-9-]{0,39}$/.test(id) ? id : null;
}

const AGENT_NAMES: Record<string, string> = {
  litellm: 'LiteLLM proxy',
  'fmls-refresh': 'FMLS refresh',
  'mac-report': 'Mac report',
};

/** `render-worker-cpu-2` → "Render worker CPU 2". */
export function agentName(id: string): string {
  const known = AGENT_NAMES[id];
  if (known) return known;
  const words = id.split('-').map((w) => (w === 'cpu' ? 'CPU' : w));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Which queues an agent drains, by its id. Null for one that drains none. */
export function agentFamily(id: string): 'render' | 'seedance' | null {
  if (id === 'render-worker' || id.startsWith('render-worker-')) return 'render';
  if (id === 'seedance-worker') return 'seedance';
  return null;
}

/** `launchctl print gui/<uid>/<label>` — how often launchd has started the job. */
export function parseLaunchctlRuns(text: string): number | null {
  const m = text.match(/^\s*runs = (\d+)\s*$/m);
  return m?.[1] ? Number(m[1]) : null;
}

/**
 * `launchctl print-disabled gui/<uid>` — the labels switched off to stay off.
 * launchd prints `=> disabled`; before macOS 13 it was `=> true`.
 */
export function parseDisabled(text: string): Set<string> {
  return new Set(
    [...text.matchAll(/"([^"]+)"\s*=>\s*(?:disabled|true)\b/g)].map((m) => m[1] ?? ''),
  );
}

/** The two plist keys that make a job a scheduled one rather than a daemon. */
export interface PlistSchedule {
  StartInterval?: number;
  StartCalendarInterval?: CalendarEntry | CalendarEntry[];
}
interface CalendarEntry {
  /** 0–7, Sunday both 0 and 7. Absent: every day. */
  Weekday?: number;
  Hour?: number;
  Minute?: number;
}

export interface AgentSchedule {
  /** "every 5 min", "01:17 · 07:17 · 13:17 · 19:17", "Sun 04:47". */
  label: string;
  /** Longest stretch between two starts when the schedule is kept. */
  maxGapSec: number;
}

const two = (n: number) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MIN = 1440;

/**
 * Null for a job with no schedule — one launchd is meant to keep running.
 * Calendar entries are read as daily times, or weekly ones where they name a
 * weekday (phase1477: the weekly count read as a daily one was called late
 * from its third day on); an entry without an hour is one that fires every
 * hour.
 */
export function describeSchedule(plist: PlistSchedule): AgentSchedule | null {
  if (typeof plist.StartInterval === 'number' && plist.StartInterval > 0) {
    const s = plist.StartInterval;
    return {
      label: s % 3600 === 0 ? `every ${s / 3600} h` : `every ${Math.round(s / 60)} min`,
      maxGapSec: s,
    };
  }
  const raw = plist.StartCalendarInterval;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];
  if (entries.length === 0) return null;
  if (entries.some((e) => typeof e.Hour !== 'number')) {
    return { label: 'every hour', maxGapSec: 3600 };
  }
  const weekly = entries.some((e) => typeof e.Weekday === 'number');
  const cycle = weekly ? 7 * DAY_MIN : DAY_MIN;
  // An entry with no weekday among ones that have it runs on all seven.
  const starts = entries
    .flatMap((e) => {
      const at = (e.Hour ?? 0) * 60 + (e.Minute ?? 0);
      if (!weekly) return [at];
      const days = typeof e.Weekday === 'number' ? [e.Weekday % 7] : [0, 1, 2, 3, 4, 5, 6];
      return days.map((d) => d * DAY_MIN + at);
    })
    .sort((a, b) => a - b);
  let gap = 0;
  starts.forEach((m, i) => {
    const next = starts[(i + 1) % starts.length] ?? m;
    gap = Math.max(gap, (next - m + cycle) % cycle || cycle);
  });
  const clock = (m: number) => `${two(Math.floor((m % DAY_MIN) / 60))}:${two(m % 60)}`;
  return {
    label: starts
      .map((m) => (weekly ? `${DAYS[Math.floor(m / DAY_MIN)]} ${clock(m)}` : clock(m)))
      .join(' · '),
    maxGapSec: gap * 60,
  };
}
