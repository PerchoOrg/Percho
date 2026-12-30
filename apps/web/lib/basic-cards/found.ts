/**
 * Each community once (phase1554). The table holds a community as its plats
 * were recorded, so one name in one place may be several rows, and a row with
 * no film may be the community whose film hangs on another. PURE.
 */
import { normalizeSubdivision } from '@/lib/fmls-stats/build';
import { haversineMiles } from '@/lib/geo/distance';

/** Two rows of one name this near are one community. */
const SAME_MILES = 3;

export interface Placed {
  name: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
}

const nameKey = (name: string) => normalizeSubdivision(name) || name.trim().toLowerCase();

function samePlace(a: Placed, b: Placed): boolean {
  if (a.lat !== null && a.lng !== null && b.lat !== null && b.lng !== null) {
    return haversineMiles({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) <= SAME_MILES;
  }
  return a.city !== null && a.city === b.city;
}

/**
 * The rows without the ones that are a community already there: `taken` (those
 * with a film) and the rows before. Give the row to keep first.
 */
export function oneACommunity<T extends Placed>(rows: readonly T[], taken: readonly Placed[]): T[] {
  const seen = new Map<string, Placed[]>();
  const add = (p: Placed) => {
    const key = nameKey(p.name);
    seen.set(key, [...(seen.get(key) ?? []), p]);
  };
  taken.forEach(add);
  return rows.filter((r) => {
    if ((seen.get(nameKey(r.name)) ?? []).some((p) => samePlace(p, r))) return false;
    add(r);
    return true;
  });
}
