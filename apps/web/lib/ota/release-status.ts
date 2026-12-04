/**
 * How far the store app is behind main (phase671; owner 2026-12-04, asked
 * whether the dev build and the store build + OTA are the same: 「做2」 — a
 * line on the Dashboard saying what main has that the store app does not).
 *
 * The Mac works it out (`scripts/admin/ota-status.ts`) and writes one
 * `app_release_status` row per live runtime; these are the pure parts.
 *
 * What the store app runs is, per runtime, the newest update on the
 * `production` branch. Its source is exact when the publisher tagged the
 * tree it published (`ota/<group>`, `scripts/admin/tag-ota.sh`); otherwise
 * only the commit EAS recorded is known — and a narrow OTA (the last
 * released commit + chosen files) records its base, so the gap read from it
 * also lists changes that went out on top. `exact` says which.
 */

/** One update as `eas update:list --json` lists it, newest first. */
export type ListedUpdate = { group: string; runtimeVersion: string };

/** The newest update group of each runtime, in the list's order. */
export function latestPerRuntime(updates: readonly ListedUpdate[]): ListedUpdate[] {
  const seen = new Set<string>();
  const out: ListedUpdate[] = [];
  for (const u of updates) {
    if (seen.has(u.runtimeVersion)) continue;
    seen.add(u.runtimeVersion);
    out.push(u);
  }
  return out;
}

/**
 * The store build an update was published for, read off its message: every
 * OTA since the first names it in brackets at the end — "… (25)".
 */
export function buildOf(message: string | null | undefined): string | null {
  const m = message?.trim().match(/\((\d{1,4})\)$/);
  return m?.[1] ?? null;
}

/**
 * Whether a changed file is one the phone runs. `app.json` and `eas.json`
 * differ on purpose in every OTA checkout (each runtime's build number and
 * plugins), and tests, scripts and docs never reach a phone.
 */
export function isAppPath(path: string): boolean {
  if (!path.startsWith('apps/mobile/') && !path.startsWith('packages/shared/')) return false;
  if (path === 'apps/mobile/app.json' || path === 'apps/mobile/eas.json') return false;
  if (/\.test\.tsx?$/.test(path)) return false;
  if (/^apps\/mobile\/(test|scripts)\//.test(path)) return false;
  if (path.endsWith('.md')) return false;
  return true;
}

export type BehindCommit = { sha: string; subject: string; at: string };

/**
 * `git log --format=%h%x09%cI%x09%s` → commits, merges left out (a merge
 * says "Merge phaseN" and its commits are already listed).
 */
export function parseLog(text: string): BehindCommit[] {
  return text
    .split('\n')
    .map((line) => line.split('\t'))
    .flatMap(([sha, at, ...rest]) => {
      const subject = rest.join('\t').trim();
      if (!sha || !at || !subject || subject.startsWith('Merge ')) return [];
      return [{ sha, subject, at }];
    });
}

/** "phase665.1: in-app feedback …" → "phase665.1"; null without one. */
export function phaseOf(subject: string): string | null {
  return subject.match(/^(phase\d+(?:\.\d+)*)\b/)?.[1] ?? null;
}

/**
 * The commits behind, one line per phase: its id and the first commit's
 * words (they read best), oldest first. Commits without a phase stand alone.
 */
export function byPhase(commits: readonly BehindCommit[]): { phase: string; subject: string }[] {
  const out = new Map<string, string>();
  // git log is newest first; the phase's first commit is its last line.
  for (const c of [...commits].reverse()) {
    const phase = phaseOf(c.subject) ?? c.sha;
    if (!out.has(phase)) out.set(phase, c.subject.replace(/^phase\d+(?:\.\d+)*:\s*/, ''));
  }
  return [...out].map(([phase, subject]) => ({ phase, subject }));
}
