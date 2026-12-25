/**
 * The city half of a storyboard send-back (phase1032): the marked photos are
 * swapped in the film's script (`swapCityPhotos`) before `plan` cuts it, and
 * the script is stored where it is kept — the run's draft, or the row for a
 * run from before drafts (phase1308) — so the board and the film agree.
 */
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import { readScript, storeScript } from '../poi/tour-steps/city-draft';
import type { KeepBoard } from '../poi/tour-steps/plan';
import type { RunRow, TourDb } from '../poi/tour-steps/shared';
import { swapCityPhotos } from './city-swap';

export async function keepCityShots(sb: TourDb, run: RunRow, keep: KeepBoard) {
  // A city's script, or an area's from its own tables (phase1303).
  const script = await readScript(sb, run);
  if (!script) throw new Error('this city has no film script to keep');
  const pool = await readCityPhotoPool(sb, run.entity_id, script.name, undefined, run.scope);
  const out = swapCityPhotos(script.film.lines, keep.rejected, pool);
  if (out.swapped.length > 0 || out.dropped.length > 0) {
    await storeScript(sb, run, script.from, { ...script.film, lines: out.lines });
  }
  return { swapped: out.swapped, dropped: out.dropped, held: out.held };
}
