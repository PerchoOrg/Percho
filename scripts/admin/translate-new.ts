/**
 * What a script calls once it has written a place's page text (phase1218): the
 * new lines, in the app's other four languages, there and then. A film's own
 * words are the render worker's to ask for (`translate_film` in `worker.py`).
 *
 * A place without a film is passed over by `app:translate` itself, so a caller
 * hands on every slug it wrote. A failure leaves the lines in English and does
 * not fail the caller.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const WEB = fileURLToPath(new URL('../../apps/web', import.meta.url));
/** Past this many, every filmed place is looked over instead of being named. */
const NAMED = 500;

export function translateLines(slugs: readonly string[], kind: 'community' | 'city'): void {
  if (slugs.length === 0) return;
  const named = slugs.length <= NAMED ? [...slugs, ...(kind === 'city' ? ['--city'] : [])] : [];
  const run = spawnSync('pnpm', ['--silent', 'app:translate', '--apply', '--lines', ...named], {
    cwd: WEB,
    stdio: 'inherit',
  });
  if (run.status !== 0)
    console.warn('translation failed; the new lines are in English: pnpm app:translate --apply');
}
