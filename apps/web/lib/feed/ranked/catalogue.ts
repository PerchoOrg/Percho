/**
 * The whole catalogue a ranked page is chosen from (phase460).
 *
 * Read through the pool endpoint itself (`app/api/mobile/feed/route.ts`), in
 * process, so the cards a ranked page returns are byte for byte the cards the
 * pool endpoint would — the same DTOs, the same films, the same §0.2 gate —
 * and the two cannot drift. The pool endpoint already returns every filmed
 * neighbourhood and city on each page (`videosOnly`); homes are paged, so they
 * are read page by page to the end.
 *
 * Held for a few minutes per instance: reading 10,000 homes on every request
 * would cost more than ranking them.
 */
import { GET as poolGet } from '@/app/api/mobile/feed/route';
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import type { PoolListingDTO } from '@/lib/feed/listing-gate';
import { syntheticHomes } from '@/lib/feed/ranked/synthetic-homes';

export interface Catalogue {
  communities: PoolCommunityDTO[];
  cities: GeoUnitDTO[];
  /**
   * The metro areas on show (phase1461), carried through as the pool endpoint
   * sent them. Not ranked and not among `cities`: an area is no item of the
   * deck's order, and nothing is measured from it.
   */
  areas: GeoUnitDTO[];
  homes: PoolListingDTO[];
}

interface PoolBody {
  done: boolean;
  pool: {
    geoUnits: GeoUnitDTO[];
    communities: PoolCommunityDTO[];
    listings: PoolListingDTO[];
    areas?: GeoUnitDTO[];
  };
}

const PAGE = 40;
/** 10,000 homes at 40 a page; past this the catalogue needs its own table. */
const MAX_PAGES = 250;
const TTL_MS = 5 * 60 * 1000;

const held = new Map<string, { at: number; catalogue: Promise<Catalogue> }>();

async function poolPage(stage: number, offset: number, homes: boolean): Promise<PoolBody> {
  const q = new URLSearchParams({
    stage: String(stage),
    offset: String(offset),
    limit: String(PAGE),
    videosOnly: '1',
    ...(homes ? {} : { listings: '0' }),
  });
  const res = await poolGet(new Request(`http://internal/api/mobile/feed?${q.toString()}`));
  if (!res.ok) throw new Error(`pool page ${offset}: HTTP ${res.status}`);
  // Our own endpoint's body, read back in process.
  return (await res.json()) as PoolBody;
}

/** The first page, tried twice: a database read can time out under load. */
async function firstPage(stage: number, homes: boolean): Promise<PoolBody> {
  try {
    return await poolPage(stage, 0, homes);
  } catch {
    return poolPage(stage, 0, homes);
  }
}

async function read(stage: number, homes: boolean): Promise<Catalogue> {
  const first = await firstPage(stage, homes);
  const all = [...first.pool.listings];
  let done = first.done || !homes;
  for (let page = 1; !done && page < MAX_PAGES; page++) {
    const next = await poolPage(stage, page * PAGE, homes);
    all.push(...next.pool.listings);
    done = next.done || next.pool.listings.length === 0;
  }
  const seen = new Set<string>();
  return {
    communities: first.pool.communities,
    cities: first.pool.geoUnits,
    // On the first page alone, which is the one read here.
    areas: first.pool.areas ?? [],
    homes: all.filter((h) => {
      if (seen.has(h.id)) return false;
      seen.add(h.id);
      return true;
    }),
  };
}

export async function loadCatalogue(opts: {
  stage: number;
  homes: boolean;
  synthetic?: number;
}): Promise<Catalogue> {
  // Synthetic homes stand on the real neighbourhoods and cities, without
  // reading a single real home.
  const real = opts.synthetic !== undefined ? false : opts.homes;
  const key = `${opts.stage}|${real ? 'homes' : 'places'}`;
  const now = Date.now();
  let entry = held.get(key);
  if (entry === undefined || now - entry.at > TTL_MS) {
    entry = { at: now, catalogue: read(opts.stage, real) };
    held.set(key, entry);
    // A failed read is not held: the next request tries again.
    entry.catalogue.catch(() => held.delete(key));
  }
  const catalogue = await entry.catalogue;
  if (opts.synthetic === undefined) return catalogue;
  // Made once per catalogue and count, not on every request.
  const made = `${key}|${opts.synthetic}`;
  let homes = synthetic.get(made);
  if (homes === undefined || homes.of !== catalogue) {
    homes = {
      of: catalogue,
      homes: syntheticHomes(opts.synthetic, catalogue.communities, catalogue.cities),
    };
    synthetic.set(made, homes);
  }
  return { ...catalogue, homes: homes.homes };
}

const synthetic = new Map<string, { of: Catalogue; homes: PoolListingDTO[] }>();
