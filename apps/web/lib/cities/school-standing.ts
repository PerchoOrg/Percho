/**
 * A city's best public schools by Georgia Milestones proficiency (phase843) —
 * what the `profile` step says about schools when no publisher's ranking of
 * them could be checked. The same standing the city page's Schools sheet
 * prints (`scripts/admin/build-city-schools.ts`): the share of the state's
 * schools at that level a school is within, rounded up.
 */
import { milesBetween } from '@/lib/communities/profile-build';
import { milestones } from '@/lib/listings/schools';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import type { Json } from '@/lib/supabase/database.types';

/** A school this close to the city's centre is the city's, whatever its mailing address. */
const AROUND_MILES = 3.5;
const LEVELS = ['elementary', 'middle', 'high'] as const;
type Level = (typeof LEVELS)[number];

export interface ScoredSchool {
  name: string;
  level: Level;
  /** Top N% of the state's schools at its level. */
  share: number;
  year: string;
}

/** Top `perLevel` of each level, best first. PURE. */
export function bestByLevel(schools: readonly ScoredSchool[], perLevel = 2): ScoredSchool[] {
  return LEVELS.flatMap((level) =>
    schools
      .filter((s) => s.level === level)
      .sort((a, b) => a.share - b.share || a.name.localeCompare(b.name))
      .slice(0, perLevel),
  );
}

export async function cityScoredSchools(
  sb: TourDb,
  city: { name: string; lat: number; lng: number },
): Promise<ScoredSchool[]> {
  type Row = {
    name: string;
    level: string | null;
    city: string | null;
    lat: number | null;
    lng: number | null;
    test_scores: Json;
  };
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('k12_schools')
      .select('name, level, city, lat, lng, test_scores')
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`k12_schools: ${error.message}`);
    rows.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < 1000) break;
  }
  const scored = rows.flatMap((s) => {
    const m = milestones(s.test_scores);
    const level = LEVELS.find((l) => l === s.level);
    return m && level ? [{ ...s, level, pct: Math.round(m.pct), year: m.year }] : [];
  });
  const mine = scored.filter(
    (s) =>
      (s.city ?? '').trim().toLowerCase() === city.name.trim().toLowerCase() ||
      (typeof s.lat === 'number' &&
        typeof s.lng === 'number' &&
        milesBetween(city.lat, city.lng, s.lat, s.lng) <= AROUND_MILES),
  );
  return mine.map((s) => {
    const all = scored.filter((x) => x.level === s.level);
    const rank = all.filter((x) => x.pct > s.pct).length + 1;
    return {
      name: s.name,
      level: s.level,
      share: Math.min(100, Math.max(1, Math.ceil((rank / all.length) * 100))),
      year: s.year,
    };
  });
}
