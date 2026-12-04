/**
 * How far the store app is behind main, for the Dashboard (phase671).
 *
 * Owner 2026-12-04, asked whether the dev build and the store build + OTA
 * are always the same — they are not: main moves ahead of the last OTA, a
 * narrow OTA ships only chosen files, and native code needs a store build.
 * He chose 「做2」: show the gap.
 *
 * Each look:
 *   1. `git fetch origin main --tags` (fetch only — no checkout moves).
 *   2. `eas update:list --branch production`: the newest update of each
 *      runtime published in the last `LIVE_DAYS` days.
 *   3. Its source: the `ota/<group>` tag when the publisher made one
 *      (`scripts/admin/tag-ota.sh`), exact; else the commit EAS recorded,
 *      which for a narrow OTA is only its base.
 *   4. The app files that differ from origin/main (`isAppPath`), and main's
 *      commits since the source that touch them.
 *   5. One `app_release_status` row per runtime; rows of runtimes no longer
 *      live are removed.
 *
 * launchd keeps this running (`com.percho.ota-status.plist`). Like
 * `notify-community-requests.ts` it never ends and each look is `--once` in a
 * process of its own, so a merge reaches it without a restart. After loading
 * the plist: `launchctl kickstart gui/$(id -u)/com.percho.ota-status`.
 *
 * Usage, from apps/web:
 *   pnpm ota:status --dry    # print what it finds; writes nothing
 *   pnpm ota:status --once   # one look, then stop
 *   pnpm ota:status          # look every fifteen minutes, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import {
  type ListedUpdate,
  buildOf,
  isAppPath,
  latestPerRuntime,
  parseLog,
} from '../../apps/web/lib/ota/release-status.js';

const LOOK_EVERY_MS = 15 * 60_000;
const LIVE_DAYS = 30;
// Run from apps/web, as the usage says.
const REPO = resolve(process.cwd(), '../..');
const MOBILE = resolve(REPO, 'apps/mobile');

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

function run(cmd: string, args: string[], cwd = REPO): string {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (r.status !== 0) {
    throw new Error(
      `${cmd} ${args.slice(0, 3).join(' ')} failed: ${(r.stderr ?? '').slice(0, 300)}`,
    );
  }
  return r.stdout;
}

const git = (...args: string[]) => run('git', args).trim();

function eas(args: string[]): unknown {
  return JSON.parse(run('npx', ['-y', 'eas-cli', ...args, '--json'], MOBILE));
}

type Viewed = {
  group: string;
  runtimeVersion: string;
  message?: string;
  createdAt: string;
  gitCommitHash?: string;
};

async function look(dry: boolean) {
  git('fetch', '-q', 'origin', 'main', '--tags');
  const main = git('rev-parse', 'origin/main');

  const listed = eas([
    'update:list',
    '--branch',
    'production',
    '--limit',
    '30',
    '--non-interactive',
  ]) as {
    currentPage?: ListedUpdate[];
  };
  const latest = latestPerRuntime(listed.currentPage ?? []);

  const rows = [];
  for (const u of latest) {
    const v = eas(['update:view', u.group]) as Viewed | Viewed[];
    const one = Array.isArray(v) ? v[0] : v;
    if (!one) continue;
    if (Date.now() - Date.parse(one.createdAt) > LIVE_DAYS * 86_400_000) continue;

    let base: string;
    let exact = false;
    try {
      base = git('rev-parse', '-q', '--verify', `refs/tags/ota/${u.group}^{commit}`);
      exact = true;
    } catch {
      if (!one.gitCommitHash) {
        console.warn(`[ota-status] ${u.group}: no tag and no commit — skipped`);
        continue;
      }
      base = one.gitCommitHash;
    }

    const files = git('diff', '--name-only', base, main).split('\n').filter(isAppPath);
    const behind =
      files.length === 0
        ? []
        : parseLog(
            git(
              'log',
              '--no-merges',
              '--format=%h%x09%cI%x09%s',
              `${base}..${main}`,
              '--',
              ...files,
            ),
          );

    rows.push({
      runtime: u.runtimeVersion,
      build_label: buildOf(one.message),
      update_group: u.group,
      update_message: one.message ?? null,
      published_at: one.createdAt,
      base_commit: base,
      exact,
      main_commit: main,
      files_behind: files.length,
      behind,
      checked_at: new Date().toISOString(),
    });
  }

  for (const r of rows) {
    console.warn(
      `[ota-status] build ${r.build_label ?? '?'} (${r.runtime.slice(0, 8)}): ${r.files_behind} files, ${r.behind.length} commits behind main${r.exact ? '' : ' (base only)'}`,
    );
  }
  if (dry) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  if (rows.length > 0) {
    const { error } = await sb.from('app_release_status').upsert(rows, { onConflict: 'runtime' });
    if (error) throw new Error(`upsert failed: ${error.message}`);
  }
  const live = rows.map((r) => r.runtime);
  const gone = sb.from('app_release_status').delete();
  const { error } = await (live.length > 0
    ? gone.not('runtime', 'in', `(${live.map((r) => `"${r}"`).join(',')})`)
    : gone.neq('runtime', ''));
  if (error) throw new Error(`cleanup failed: ${error.message}`);
}

async function main() {
  const dry = process.argv.includes('--dry');
  if (dry || process.argv.includes('--once')) {
    await look(dry);
    return;
  }
  for (;;) {
    spawnSync('pnpm', ['--silent', 'ota:status', '--once'], { stdio: 'inherit' });
    await new Promise((r) => setTimeout(r, LOOK_EVERY_MS));
  }
}

main().catch((err) => {
  console.error('[ota-status]', err instanceof Error ? err.message : err);
  process.exit(1);
});
