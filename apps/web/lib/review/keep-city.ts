/**
 * The city half of a storyboard send-back (phase1032): the marked photos are
 * swapped in the city's script (`swapCityPhotos`) before `plan` cuts it, and
 * the script is stored, so the board, the profile and the film agree.
 */
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import { parseCityProfile } from '@/lib/zod/city-profile';
import type { KeepBoard } from '../poi/tour-steps/plan';
import { cityTablesOf } from '../poi/tour-steps/scope';
import { type RunRow, type TourDb, asJson, mustWrite } from '../poi/tour-steps/shared';
import { swapCityPhotos } from './city-swap';

export async function keepCityShots(sb: TourDb, run: RunRow, keep: KeepBoard) {
  // A city's script, or an area's in its own table (phase1303).
  const place = cityTablesOf(run.scope).place;
  const { data: city } = await sb
    .from(place)
    .select('name, profile')
    .eq('id', run.entity_id)
    .maybeSingle();
  const profile = parseCityProfile(city?.profile);
  if (!city || !profile) throw new Error('this city has no film script to keep');
  const pool = await readCityPhotoPool(sb, run.entity_id, city.name, undefined, run.scope);
  const out = swapCityPhotos(profile.film.lines, keep.rejected, pool);
  if (out.swapped.length > 0 || out.dropped.length > 0) {
    await mustWrite(
      'store the script with the sent-back photos swapped',
      sb
        .from(place)
        .update({ profile: asJson({ ...profile, film: { ...profile.film, lines: out.lines } }) })
        .eq('id', run.entity_id),
    );
  }
  return { swapped: out.swapped, dropped: out.dropped, held: out.held };
}
