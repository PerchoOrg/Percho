/**
 * Synthetic homes, for ranking at FMLS scale before FMLS (phase460).
 *
 * Owner, 2026-11-29: 「假设你有一些测试数据 不要被block 我们的目的是fmls接入后
 * 无缝衔接」. These are made up — never stored, never shown to anyone who did
 * not ask for them by name (`fixture: "synthetic"` on `/api/mobile/feed/ranked`)
 * — and shaped exactly as the real pool's homes are (`PoolListingDTO`), so the
 * ranking and the phone read them as they will read FMLS rows.
 *
 * Deterministic: the same `count` and neighbourhoods give the same homes. Each
 * says what it is in its address and its description.
 */
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import type { PoolListingDTO } from '@/lib/feed/listing-gate';
import { dollarsOf } from '@percho/shared/glance';

/** A small seeded generator (mulberry32) — the same homes on every call. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function priceLabel(price: number): string {
  return price >= 1_000_000
    ? `$${(price / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`
    : `$${Math.round(price / 1000)}K`;
}

export const SYNTHETIC_PREFIX = 'synthetic-';

export function isSynthetic(id: string): boolean {
  return id.startsWith(SYNTHETIC_PREFIX);
}

/**
 * `count` homes: about six in ten inside one of `communities` (priced around
 * its own figure), the rest elsewhere in one of the filmed `cities` (priced
 * around its median, wider). The picture is the neighbourhood's or the city's
 * own still — there is no photo of a home that does not exist.
 */
export function syntheticHomes(
  count: number,
  communities: readonly PoolCommunityDTO[],
  cities: readonly GeoUnitDTO[],
): PoolListingDTO[] {
  const r = seeded(20261129);
  const normal = () => {
    let s = 0;
    for (let i = 0; i < 6; i++) s += r();
    return s - 3;
  };
  const filmed = cities.filter((c) => c.glance);
  const homes: PoolListingDTO[] = [];
  for (let i = 0; i < count; i++) {
    const inside = communities.length > 0 && r() < 0.6;
    const c = inside ? communities[Math.floor(r() * communities.length)] : undefined;
    // A home in a neighbourhood is in that neighbourhood's city.
    const drawn = filmed[Math.floor(r() * filmed.length)];
    const city = (c?.geoUnitId ? cities.find((u) => u.id === c.geoUnitId) : undefined) ?? drawn;
    const base =
      (c ? dollarsOf(c.glance?.cells[0]?.value ?? '') : undefined) ??
      (city ? dollarsOf(city.glance?.cells[0]?.value ?? '') : undefined) ??
      600_000;
    const price = Math.max(
      150_000,
      Math.round((base * Math.exp(normal() * (inside ? 0.18 : 0.35))) / 5000) * 5000,
    );
    const beds = Math.max(2, Math.min(7, Math.round(2 + (price / 250_000) * 0.6 + normal() * 0.8)));
    const sqft = Math.max(900, Math.round((beds * 560 + normal() * 400) / 10) * 10);
    const yearBuilt = Math.round(1975 + r() * 50);
    const lat = (c?.lat ?? city?.centroid.lat ?? 34) + (r() - 0.5) * 0.02;
    const lng = (c?.lng ?? city?.centroid.lng ?? -84.2) + (r() - 0.5) * 0.02;
    const id = `${SYNTHETIC_PREFIX}${i + 1}`;
    const unitId = c?.geoUnitId ?? city?.id;
    homes.push({
      id,
      slug: id,
      address: `Test home ${i + 1}`,
      priceLabel: priceLabel(price),
      price,
      bedBathSqft: `${beds} bd · ${Math.max(2, beds - 1)} ba · ${sqft.toLocaleString('en-US')} sqft`,
      heroUrl: c?.heroUrl ?? city?.heroUrl ?? '',
      lat,
      lng,
      ...(c ? { communityId: c.slug, communityName: c.name } : {}),
      ...(c?.county ? { communityCounty: c.county } : {}),
      ...(city ? { city: city.name, state: city.state } : {}),
      description: ['Synthetic test home — made up to test ranking. Not a real listing.'],
      ...(unitId ? { geoUnitId: unitId } : {}),
      yearBuilt,
      sqft,
      beds,
    });
  }
  return homes;
}
