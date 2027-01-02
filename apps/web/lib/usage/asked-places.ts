/**
 * The places people asked for from the app, one row a place (phase1684), for
 * the Requests page. Owner, 2027-01-02, of the requests for Greater
 * Boston and Greater Cincinnati: 「这些是重要request 应该放到醒目的地方」.
 *
 * A request is stored as its words. Since phase1554 most come from "Ask us to
 * make a video tour" on a place with no film, and a city's or a metro area's
 * says so in the words the app made of its name (`placeTour`,
 * apps/mobile/lib/place/tour-ask.ts), not in a column: they are read back here.
 *
 * Pure; the page does the reads.
 */
import { mobileSearchQuerySchema } from '@/lib/zod/mobile-search';

export interface RequestRow {
  q: string;
  place_kind: string | null;
  place_name: string | null;
  community_id: string | null;
  install_id: string;
  user_id: string | null;
  lat: number | null;
  lng: number | null;
  pin_near: string | null;
  created_at: string;
}

export interface KnownPlaces {
  communities: readonly {
    id: string;
    slug: string;
    name: string;
    city: string | null;
    state: string | null;
  }[];
  cities: readonly { id: string; slug: string; name: string; state: string | null }[];
  areas: readonly { id: string; slug: string; name: string; state: string }[];
}

export type AskedLevel = 'community' | 'city' | 'area';

export interface AskedPlace {
  /** The place, or the words when they name none Percho holds. */
  key: string;
  place: { level: AskedLevel; id: string; href: string } | null;
  name: string;
  /** "Metro area · MA"; for words, where their pin was put. */
  detail: string;
  q: string;
  /** Who asked, the latest first, each once. */
  askers: { userId: string | null; installId: string }[];
  lastAt: string;
}

/** The words as a request stores them, cut at the same length. */
function stored(words: string): string | null {
  const q = mobileSearchQuerySchema.safeParse(words);
  return q.success ? q.data : null;
}

/** Where a request's pin was put (phase625): the community nearest it, else the point. */
function pinWords(r: RequestRow): string {
  if (r.lat === null || r.lng === null) return 'Not a place Percho knows';
  return `Pin near ${r.pin_near ?? `${r.lat.toFixed(3)}, ${r.lng.toFixed(3)}`}`;
}

type Named = Pick<AskedPlace, 'key' | 'place' | 'name' | 'detail'>;

function named(r: RequestRow, known: KnownPlaces): Named {
  const community = known.communities.find((c) => c.id === r.community_id);
  if (community) {
    return {
      key: `community:${community.id}`,
      place: { level: 'community', id: community.id, href: `/c/${community.slug}` },
      name: community.name,
      detail: ['Community', community.city].filter(Boolean).join(' · '),
    };
  }
  const area = known.areas.find((a) => stored(`${a.name} metro area`) === r.q);
  if (area) {
    return {
      key: `area:${area.id}`,
      place: { level: 'area', id: area.id, href: `/watch/area/${area.slug}` },
      name: area.name,
      detail: `Metro area · ${area.state}`,
    };
  }
  const city =
    known.cities.find((c) => stored(`${c.name} ${c.state}`) === r.q) ??
    known.cities.find((c) => r.place_kind === 'city' && c.name === r.place_name);
  if (city) {
    return {
      key: `city:${city.id}`,
      place: { level: 'city', id: city.id, href: `/watch/city/${city.slug}` },
      name: city.name,
      detail: ['City', city.state].filter(Boolean).join(' · '),
    };
  }
  return {
    key: `words:${r.q}`,
    place: null,
    name: r.place_name ?? `“${r.q}”`,
    detail: r.place_kind === 'city' ? 'City' : pinWords(r),
  };
}

/** Every place asked for, once each, the one asked for last first. */
export function askedPlaces(rows: readonly RequestRow[], known: KnownPlaces): AskedPlace[] {
  const byKey = new Map<string, AskedPlace>();
  for (const r of [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    const n = named(r, known);
    const asker = { userId: r.user_id, installId: r.install_id };
    const seen = byKey.get(n.key);
    if (!seen) {
      byKey.set(n.key, { ...n, q: r.q, askers: [asker], lastAt: r.created_at });
      continue;
    }
    const same = (a: typeof asker) =>
      asker.userId ? a.userId === asker.userId : a.installId === asker.installId;
    if (!seen.askers.some(same)) seen.askers.push(asker);
  }
  return [...byKey.values()];
}
