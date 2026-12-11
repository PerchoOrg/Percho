/**
 * What a Community Picks card opens under its figures (phase923; owner:
 * 「网页上有没有可能显示我们app里卡片结束后的highlights 地图和tools？」): the
 * page the app shows after a film — Highlights, Map, Tools — drawn from the
 * same answer the app reads (`AroundDTO`, `lib/communities/around.ts`), shaped
 * here for the web. PURE: the read is `placeExplore` in `./server.ts`.
 *
 * The app's rules carry over: the film's own places lead their kind and a
 * community's own internal places are never listed (both decided in
 * `groupAround`); no title and no count; a city's places show no distance
 * (owner 2026-12-06: 「城市不需要距离 社区需要」); Tools are the place's links
 * under their headings, each with its site's icon.
 */
import type { AroundDTO } from '@/lib/communities/around';

export type ExploreTile = {
  id: string;
  name: string;
  photo: string;
  /** "0.7 mi" for a community's place; null for a city's. */
  distance: string | null;
  /** What a centre holds: "Regal Avalon, Rumi's Kitchen +1". */
  alsoHere: string | null;
};

export type ExplorePin = { id: string; name: string; lat: number; lng: number; photo: string };

export type ExploreLink = { label: string; url: string; icon: string | null };

export type PickExplore = {
  highlights: { kind: string; places: ExploreTile[] }[];
  map: {
    /** The community, drawn as the white badge with the red heart; null for a city. */
    home: { lat: number; lng: number } | null;
    /** A city's limits; empty for a community. */
    limits: { lat: number; lng: number }[];
    pins: ExplorePin[];
  };
  tools: { group: string; links: ExploreLink[] }[];
};

/** "Regal Avalon, Rumi's Kitchen +1" — the app's `alsoHereLine`. */
export function alsoHereLine(names: readonly string[] | undefined, shown = 2): string | null {
  if (!names?.length) return null;
  const head = names.slice(0, shown).join(', ');
  return names.length > shown ? `${head} +${names.length - shown}` : head;
}

/** The headings, in the app's order (`linkGroups` in the app's `lib/community/explore.ts`). */
const LINK_GROUPS = ['Community', 'Homes', 'Schools', 'Safety', 'City'];

/** A link whose page lives on someone else's host wears its owner's mark. */
const LOGO_HOST: Record<string, string> = {
  'hazards-fema.maps.arcgis.com': 'fema.gov',
};

/**
 * A site's own icon, as the app's Tools grid shows it (`logoFor`): Google's
 * favicon service by host. Null for a link that is not https — the tile then
 * wears its label's initial.
 */
export function logoFor(url: string): string | null {
  const host = url.match(/^https:\/\/([^/?#]+)/)?.[1];
  if (!host) return null;
  const domain = (LOGO_HOST[host] ?? host).replace(/^www\./, '');
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}

/** The links under their headings, in a fixed order; an unheaded link is the community's own. */
export function toolGroups(links: AroundDTO['links']): PickExplore['tools'] {
  const of = (l: { group?: string }) => l.group ?? 'Community';
  const named = new Set(LINK_GROUPS);
  const extra = [...new Set((links ?? []).map(of))].filter((g) => !named.has(g));
  return [...LINK_GROUPS, ...extra]
    .map((group) => ({
      group,
      links: (links ?? [])
        .filter((l) => of(l) === group)
        .map((l) => ({ label: l.label, url: l.url, icon: logoFor(l.url) })),
    }))
    .filter((g) => g.links.length > 0);
}

export function shapeExplore(around: AroundDTO): PickExplore {
  const inCity = around.scope === 'city';
  const highlights = around.kinds.map((k) => ({
    kind: k.label,
    places: k.places.map((p) => ({
      id: p.id,
      name: p.name,
      photo: p.photoUrl,
      distance: inCity ? null : p.distance,
      alsoHere: alsoHereLine(p.alsoHere),
    })),
  }));
  // The map draws the page's places, then the film's own that are in no kind
  // (the app's `mapPlaces`, phase706).
  const listed = around.kinds.flatMap((k) => k.places);
  const ids = new Set(listed.map((p) => p.id));
  const pins = [...listed, ...(around.filmPlaces ?? []).filter((p) => !ids.has(p.id))].map((p) => ({
    id: p.id,
    name: p.name,
    lat: p.lat,
    lng: p.lng,
    photo: p.photoUrl,
  }));
  const { lat, lng } = around.community;
  // A city has no mark at its centre: its limits are the city (phase715, 「边界就够了」).
  const home = !inCity && lat !== undefined && lng !== undefined ? { lat, lng } : null;
  return {
    highlights,
    map: { home, limits: inCity ? (around.region?.limits ?? []) : [], pins },
    tools: toolGroups(around.links),
  };
}

/**
 * A few from many, taking turns across the groups — the first of each, then
 * the second of each, … — so a short strip still shows every kind (phase926;
 * owner: 「highlights 和tool太占地方了 能不能短一些」).
 */
export function takeTurns<T>(groups: readonly (readonly T[])[], max: number): T[] {
  const out: T[] = [];
  for (let i = 0; out.length < max; i++) {
    let any = false;
    for (const g of groups) {
      const item = g[i];
      if (item === undefined) continue;
      any = true;
      out.push(item);
      if (out.length === max) break;
    }
    if (!any) break;
  }
  return out;
}
