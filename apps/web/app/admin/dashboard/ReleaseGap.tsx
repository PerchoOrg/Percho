/**
 * "Store app vs main" on the Dashboard (phase671; owner 2026-12-04, 「做2」).
 *
 * The dev build on his phone runs main through Metro; store users run their
 * build's newest OTA. One card per live store build: is it the same as main,
 * and if not, which changes main has that it lacks. Rows come from
 * `app_release_status`, written on the Mac by `scripts/admin/ota-status.ts`.
 */

import { byPhase } from '@/lib/ota/release-status';
import { formatDuration } from '@/lib/worker-hub/format';
import { z } from 'zod';

const behindSchema = z
  .array(z.object({ sha: z.string(), subject: z.string(), at: z.string() }))
  .catch([]);

export type ReleaseRow = {
  runtime: string;
  build_label: string | null;
  update_message: string | null;
  published_at: string;
  exact: boolean;
  main_commit: string;
  files_behind: number;
  behind: unknown;
  checked_at: string;
};

/** Older than this, the Mac's job has stopped and the card says so. */
const STALE_SEC = 60 * 60;
const SHOWN = 12;

export function ReleaseGap({ rows, now }: { rows: ReleaseRow[]; now: number }) {
  if (rows.length === 0) {
    return (
      <p className="text-ink2 text-sm">
        Not checked yet — the Mac's com.percho.ota-status job writes this.
      </p>
    );
  }
  const sorted = [...rows].sort((a, b) =>
    (b.build_label ?? '').localeCompare(a.build_label ?? '', 'en', { numeric: true }),
  );
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {sorted.map((r) => {
        const phases = byPhase(behindSchema.parse(r.behind));
        const same = r.files_behind === 0;
        const ago = (iso: string) => formatDuration(Math.max(0, (now - Date.parse(iso)) / 1000));
        const checkedSec = (now - Date.parse(r.checked_at)) / 1000;
        return (
          <section
            key={r.runtime}
            className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-[13px]"
          >
            <h3 className="font-semibold">Store build {r.build_label ?? r.runtime.slice(0, 8)}</h3>
            <p className="mt-0.5 text-muted text-xs">
              Last OTA {ago(r.published_at)} ago
              {r.update_message ? ` — ${r.update_message}` : ''}
            </p>
            <p className={`mt-3 font-semibold ${same ? 'text-emerald-700' : 'text-amber-700'}`}>
              ●{' '}
              {same
                ? 'Same as main'
                : `Behind main: ${phases.length} ${phases.length === 1 ? 'change' : 'changes'} (${r.files_behind} files)`}
            </p>
            {phases.length > 0 && (
              <ul className="mt-2 space-y-1">
                {phases.slice(0, SHOWN).map((p) => (
                  <li key={p.phase} className="flex gap-2">
                    <span className="shrink-0 font-medium tabular-nums">{p.phase}</span>
                    <span className="min-w-0 truncate text-ink2">{p.subject}</span>
                  </li>
                ))}
                {phases.length > SHOWN && (
                  <li className="text-ink2">and {phases.length - SHOWN} more</li>
                )}
              </ul>
            )}
            {!r.exact && !same && (
              <p className="mt-2 text-muted text-xs">
                This OTA was not tagged, so the list is read from the commit it started from — a
                narrow OTA's extra files may already be in it. Exact from the next OTA tagged with
                scripts/admin/tag-ota.sh.
              </p>
            )}
            <p className={`mt-3 text-xs ${checkedSec > STALE_SEC ? 'text-red-600' : 'text-muted'}`}>
              {checkedSec > STALE_SEC
                ? `Not checked for ${ago(r.checked_at)} — is the Mac's ota-status job running?`
                : `Checked ${ago(r.checked_at)} ago`}{' '}
              · main {r.main_commit.slice(0, 8)}
            </p>
          </section>
        );
      })}
    </div>
  );
}
