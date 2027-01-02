import { haversineMiles } from '@/lib/geo/distance';
import { type GeoJsonPolygonLike, pointInPolygon } from '@/lib/geo/point-in-polygon';

/** A school this close to the city's centre is the city's, whatever its mailing address says. */
const AROUND_MILES = 3.5;

/**
 * Whether a school is one of the city's: its mailing city is the city, or it
 * stands inside the city's limits or near its centre. Johns Creek has two
 * schools with a Johns Creek address and a dozen inside it with an Alpharetta
 * or Duluth one (phase372); South Fulton is 20 miles long and its schools'
 * addresses say Atlanta, College Park and Fairburn (phase1686). Nearby
 * schools, not an attendance zone. PURE.
 */
export function isOfCity(
  school: { city: string | null; lat: number | null; lng: number | null },
  city: {
    name: string;
    lat: number | null;
    lng: number | null;
    boundary: GeoJsonPolygonLike | null;
  },
): boolean {
  if ((school.city ?? '').trim().toLowerCase() === city.name.trim().toLowerCase()) return true;
  const { lat, lng } = school;
  if (lat === null || lng === null) return false;
  if (city.boundary && pointInPolygon(lng, lat, city.boundary)) return true;
  return (
    city.lat !== null &&
    city.lng !== null &&
    haversineMiles({ lat: city.lat, lng: city.lng }, { lat, lng }) <= AROUND_MILES
  );
}
