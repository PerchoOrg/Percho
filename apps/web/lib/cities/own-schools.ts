import { haversineMiles } from '@/lib/geo/distance';
import { type GeoJsonPolygonLike, pointInPolygon } from '@/lib/geo/point-in-polygon';

/** A school this close to the city's centre is the city's, whatever its mailing address says. */
const AROUND_MILES = 3.5;

type CityAt = {
  name: string;
  lat: number | null;
  lng: number | null;
  boundary: GeoJsonPolygonLike | null;
};
type Placed = { city: string | null; lat: number | null; lng: number | null };

/** The city's by its mailing address or by standing inside the limits. PURE. */
const inCity = (school: Placed, city: CityAt): boolean =>
  (school.city ?? '').trim().toLowerCase() === city.name.trim().toLowerCase() ||
  (school.lat !== null &&
    school.lng !== null &&
    city.boundary !== null &&
    pointInPolygon(school.lng, school.lat, city.boundary));

/**
 * Whether a school is one of the city's: its mailing city is the city, or it
 * stands inside the city's limits or near its centre. Johns Creek has two
 * schools with a Johns Creek address and a dozen inside it with an Alpharetta
 * or Duluth one (phase372); South Fulton is 20 miles long and its schools'
 * addresses say Atlanta, College Park and Fairburn (phase1686). Nearby
 * schools, not an attendance zone. PURE.
 */
export function isOfCity(school: Placed, city: CityAt): boolean {
  if (inCity(school, city)) return true;
  return (
    school.lat !== null &&
    school.lng !== null &&
    city.lat !== null &&
    city.lng !== null &&
    haversineMiles({ lat: city.lat, lng: city.lng }, { lat: school.lat, lng: school.lng }) <=
      AROUND_MILES
  );
}

/** A school further than this is another town's. */
const FURTHEST_MILES = 15;

interface SchoolAt extends Placed {
  level: string | null;
  /** The state's number for it: "GA-656-0182". */
  id: string | null;
}

/** Georgia numbers each school its charter commission runs as a district of one. */
const STATE_CHARTER = /^GA-\d{7}$/;

/** "GA-656-0182" → "GA-656". PURE. */
export const districtOf = (id: string | null): string | undefined =>
  id?.split('-').slice(0, 2).join('-');

/**
 * A city's schools: its own (`isOfCity`), and at a level where none of them is
 * of its district the nearest that is (phase1690). A town of 800 people has an
 * elementary school at most, and its page said nothing of the rest.
 *
 * The district is the one most of the schools in the city itself are in, its
 * county's first where two are level; with no school in it, its county's.
 * Hapeville is Fulton County's with Atlanta's own high school three miles off,
 * and Jenkinsburg is Butts County's beside Henry's. PURE.
 */
export function schoolsFor<S extends SchoolAt>(
  all: readonly S[],
  city: CityAt & { state: string },
  countyDistrict: string | undefined,
): { schools: S[]; district: string | undefined } {
  // Auburn and Kingston are cities of Georgia and of Washington.
  const schools = all.filter((s) => s.id?.startsWith(`${city.state}-`));
  const own = schools.filter((s) => isOfCity(s, city));
  const counts = new Map<string, number>();
  for (const s of own) {
    const d = districtOf(s.id);
    if (d && !STATE_CHARTER.test(d) && inCity(s, city)) counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const district =
    [...counts].sort(
      (a, b) => b[1] - a[1] || Number(b[0] === countyDistrict) - Number(a[0] === countyDistrict),
    )[0]?.[0] ?? countyDistrict;
  const { lat, lng } = city;
  if (!district || lat === null || lng === null) return { schools: own, district };
  const near = (['elementary', 'middle', 'high'] as const).flatMap((level) => {
    if (own.some((s) => s.level === level && districtOf(s.id) === district)) return [];
    const closest = schools
      .flatMap((s) =>
        s.level === level && districtOf(s.id) === district && s.lat !== null && s.lng !== null
          ? [{ s, miles: haversineMiles({ lat, lng }, { lat: s.lat, lng: s.lng }) }]
          : [],
      )
      .sort((a, b) => a.miles - b.miles)[0];
    return closest && closest.miles <= FURTHEST_MILES ? [closest.s] : [];
  });
  return { schools: [...own, ...near], district };
}
