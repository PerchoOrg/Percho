/**
 * Keep Percho's FMLS listings in line with the Bridge feed: update what the
 * feed changed, withdraw what may no longer be shown, and bring in the homes
 * for sale in every filmed community.
 *
 * Why (phase545): FMLS listings were snapshots of the day they were imported.
 * FMLS's display rule (2026-12-01) lets only certain statuses be shown and
 * none whose Internet display flag is off, and VOW 12.3(h) dates every
 * listing by its last update from FMLS — both need a job that keeps reading.
 *
 * Why it also brings homes in (phase783): owner, 2026-12-07, 「现在把fmls 的
 * listing全面接入communities」, then 「现场动 / 只做有片子的小区」. Every Active
 * home the feed files under a community with a film becomes a listing on
 * that community. Which homes are a community's is `rowsByCommunity`
 * (`apps/web/lib/fmls-stats/facts.ts`) — the rules its price range is read
 * by. No film is rendered and no photo is copied: the gallery is stored as
 * the feed's own URLs (`listings.remote_photos`) and the app draws it as the
 * home card's photo strip, over a track chosen here (`listings.bgm_path`).
 * No model sees a photo or a field (licence §3.7).
 *
 * Why it brings in homes under contract (phase1651): owner, 2027-01-01, search
 * is to read the homes active or pending now. They are written with
 * `status = 'pending'`, which nothing on a phone reads yet, and become
 * 'active' when they are for sale again.
 *
 * For each `listings` row with `source = 'fmls_bridge'` that is not 'inactive':
 *   - still Active / Active Under Contract / Pending and displayable → price,
 *     beds, baths, area, remarks, listing agent and office, `home_details`
 *     rewritten from the feed, `fmls_synced_at` stamped. Rules in
 *     `apps/web/lib/mls/listing-refresh.ts`. A home whose photos are the
 *     feed's has its gallery rewritten too, so it follows the listing agent's.
 *   - anything else, or gone from the feed → `status = 'inactive'`. The row,
 *     its photos and its films stay; nothing is deleted.
 *
 * For each Active, Active Under Contract or Pending home of a filmed community
 * that is not a live listing:
 *   - displayable, with an address and at least one photo → a new listing on
 *     that community, or — a home withdrawn earlier that is for sale again —
 *     its old row taken up again.
 *
 * What it does not do:
 *   - Touch the photos or films of a home imported by hand
 *     (`import-bridge-listings.ts`): its gallery is in Storage and stays as
 *     imported.
 *   - Move a listing to another community, or take one off its community.
 *   - Bring in a home outside a filmed community.
 *
 * Two kinds of pass (phase1650; owner, 2027-01-01: 「你需要实时更新 … 如果能做
 * 增量的话」). Until then every live home was read by itself, 4,800 requests
 * of the feed's 5,000 an hour, four times a day.
 *   - Everything: each live home, a hundred to a request, and every home for
 *     sale or under contract in Atlanta to find the new ones. About a hundred requests.
 *   - `--changes`: what the feed says changed since the last pass, and no
 *     other row. A few requests. It reads everything instead when the last
 *     such pass is six hours old (`apps/web/lib/mls/refresh-window.ts`).
 * Where each left off is in `mls_sync_state`: `fmls_bridge` the last pass of
 * either kind, `fmls_bridge_full` the last over everything. Changes that
 * failed are read again by the next pass, a full pass in an hour.
 *
 * Fail-safe: before any row is judged, the feed must look like the live
 * dataset (≥ MIN_LIVE_ACTIVE Active rows) — the token has fallen back to
 * FMLS's ~1,200-row test set before, where every live home reads as "gone".
 * And every listing is read before any is written: if all of several read as
 * gone, that is a wrong dataset, not that many withdrawals. A failed check
 * changes nothing; a failed request leaves that one listing as it was. Both
 * exit non-zero.
 *
 * Usage (repo-root .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * BRIDGE_SERVER_TOKEN, BRIDGE_DATASET_ID):
 *   pnpm --filter @percho/web fmls:refresh
 *   pnpm --filter @percho/web fmls:refresh --apply
 *   pnpm --filter @percho/web fmls:refresh --changes [--apply]
 *   pnpm --filter @percho/web fmls:refresh --community <slug> [--apply]
 *
 * `--community` brings in that one community's homes only (what is already
 * live is refreshed all the same). The output names a listing by its FMLS
 * number and prints no address, price or remark.
 *
 * DRY RUN BY DEFAULT. Scheduled by `com.percho.fmls-refresh.plist` (beside
 * this file), every five minutes with --changes --apply:
 *   cp scripts/admin/com.percho.fmls-refresh.plist ~/Library/LaunchAgents/
 *   launchctl load ~/Library/LaunchAgents/com.percho.fmls-refresh.plist
 *   launchctl kickstart gui/$(id -u)/com.percho.fmls-refresh   # run now
 *   tail ~/Library/Logs/percho-fmls-refresh.log
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import type { BgmCandidate } from '../../apps/web/lib/bgm/select.js';
import {
  BGM_BUCKET,
  BGM_STATE_PATH,
  BGM_VIBES,
  type BgmState,
  barredTracks,
} from '../../apps/web/lib/bgm/storage.js';
import type { PerchoCommunity } from '../../apps/web/lib/fmls-stats/build.js';
import {
  FACTS_SELECT,
  type FactsRow,
  rowsByCommunity,
} from '../../apps/web/lib/fmls-stats/facts.js';
import { type RemotePhoto, remotePhotosOf } from '../../apps/web/lib/listings/remote-photos.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import {
  galleryFromMedia,
  homeBgmPath,
  placeFieldsFromBridge,
} from '../../apps/web/lib/mls/community-homes.js';
import {
  type BridgeListingRow,
  FMLS_KEPT_STATUSES,
  decideRefresh,
  heldStatus,
} from '../../apps/web/lib/mls/listing-refresh.js';
import { FULL_EVERY_MS, changesFrom } from '../../apps/web/lib/mls/refresh-window.js';
import { imageSizeOf } from '../../apps/web/lib/poi/image-size.js';
import { readAllPages, readByIds } from '../../apps/web/lib/supabase/paginate.js';
import { nextCandidate, slugify } from '../../apps/web/lib/utils/slug.js';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const CHANGES = args.includes('--changes');
const ONLY = args.includes('--community') ? args[args.indexOf('--community') + 1] : undefined;
/** The live feed has ~39,000 Active rows; the test dataset ~1,200 rows in all. */
const MIN_LIVE_ACTIVE = 10_000;
/** Listings read at once. The pace below, not this, is what keeps to the feed's limit. */
const WORKERS = 4;
/** One request every 220 ms is 273 a minute, under the feed's 334. */
const REQUEST_GAP_MS = 220;
/** Listings read whole in one request: each carries its gallery, some 40 KB. */
const KEYS_PER_READ = 100;
/** `mls_sync_state` rows: the last pass of either kind, and the last over everything. */
const STATE = { any: 'fmls_bridge', full: 'fmls_bridge_full' } as const;
/** A full pass with a failure is made again this much later. */
const RETRY_FULL_MS = 3_600_000;
/** Photos measured at once — the feed's CDN, not its API. */
const PHOTO_WORKERS = 12;
/** A JPEG's size is in its first segments; this much is asked for before the whole file. */
const HEADER_BYTES = 65_536;

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });
const bridge = new BridgeClient({ timeoutMs: 60_000 });
const here = dirname(fileURLToPath(import.meta.url));

let nextSlot = 0;
function pace(): Promise<void> {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + REQUEST_GAP_MS;
  return new Promise((resolve) => setTimeout(resolve, at - now));
}

/** Run `job` over `items`, `workers` at a time. */
async function pooled<T>(items: T[], workers: number, job: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: workers }, async () => {
      for (let i = next++; i < items.length; i = next++) {
        const item = items[i];
        if (item !== undefined) await job(item);
      }
    }),
  );
}

/** A Percho listing made from the feed, live or withdrawn. */
interface FmlsListing {
  id: string;
  source_id: string;
  mls_number: string | null;
  price: number | null;
  status: string;
  city: string | null;
  remote_photos: unknown;
  bgm_path: string | null;
  community_id: string | null;
}

const LISTING_COLUMNS =
  'id, source_id, mls_number, price, status, city, remote_photos, bgm_path, community_id';

function fmlsListings(): Promise<FmlsListing[]> {
  return readAllPages<FmlsListing>((from, to) =>
    sb
      .from('listings')
      .select(LISTING_COLUMNS)
      .eq('source', 'fmls_bridge')
      .not('source_id', 'is', null)
      .order('id')
      .range(from, to),
  );
}

/** The same, of these homes only. */
function fmlsListingsOf(listingKeys: string[]): Promise<FmlsListing[]> {
  return readByIds<FmlsListing>(listingKeys, (batch, from, to) =>
    sb
      .from('listings')
      .select(LISTING_COLUMNS)
      .eq('source', 'fmls_bridge')
      .in('source_id', batch)
      .order('id')
      .range(from, to),
  );
}

type Heard = Pick<FmlsListing, 'price' | 'city' | 'bgm_path' | 'community_id'>;

/** What the live homes play and cost, for choosing a new home's music among them. */
function liveHeard(): Promise<Heard[]> {
  return readAllPages<Heard>((from, to) =>
    sb
      .from('listings')
      .select('price, city, bgm_path, community_id')
      .eq('source', 'fmls_bridge')
      .neq('status', 'inactive')
      .order('id')
      .range(from, to),
  );
}

/** From when to read changes; null: this pass reads everything. */
async function passFrom(now: Date): Promise<Date | null> {
  if (!CHANGES) return null;
  const { data, error } = await sb
    .from('mls_sync_state')
    .select('source_system, last_modification_timestamp');
  if (error) throw new Error(`mls_sync_state: ${error.message}`);
  const at = (name: string) =>
    data.find((d) => d.source_system === name)?.last_modification_timestamp ?? null;
  return changesFrom({ readTo: at(STATE.any), fullAt: at(STATE.full) }, now);
}

async function savePass(rows: Record<string, string>): Promise<void> {
  const { error } = await sb.from('mls_sync_state').upsert(
    Object.entries(rows).map(([name, at]) => ({
      source_system: name,
      last_modification_timestamp: at,
      updated_at: new Date().toISOString(),
    })),
  );
  if (error) throw new Error(`mls_sync_state: ${error.message}`);
}

type Community = PerchoCommunity & { slug: string };

/** The communities with a film, as `build-community-facts.ts` reads them. */
async function filmedCommunities(): Promise<Community[]> {
  const films = await readAllPages<{ community_id: string | null }>((from, to) =>
    sb
      .from('tour_assemblies')
      .select('community_id')
      .eq('status', 'ready')
      .order('id')
      .range(from, to),
  );
  const ids = [...new Set(films.flatMap((f) => (f.community_id ? [f.community_id] : [])))];
  // A batch of ids at a time: one request for all of them is refused past
  // 600-odd, and stopped this job at 667 films (2026-12-29).
  const communities = await readByIds<Community>(ids, (batch, from, to) =>
    sb
      .from('communities')
      .select('id, slug, name, county, lat, lng')
      .in('id', batch)
      .order('id')
      .range(from, to),
  );
  return communities.sort((a, b) => (a.slug < b.slug ? -1 : 1));
}

type FeedRow = FactsRow & { StandardStatus: string | null };

/** Every home for sale or under contract in the feed, by its bulk door. */
const homesInFeed = (): Promise<FeedRow[]> =>
  bridge.replicateProperties<FeedRow>(
    {
      raw: `(${FMLS_KEPT_STATUSES.map((s) => `StandardStatus eq '${s}'`).join(' or ')}) and PropertyType eq 'Residential'`,
    },
    [...FACTS_SELECT, 'StandardStatus'],
    pace,
  );

/**
 * ListingKey → its filmed community, over the whole feed. The homes for sale
 * are filed among themselves, as the figures on a community's page are; those
 * under contract among all of them, since where a name's homes lie is the
 * middle of its homes.
 */
function filedInFeed(
  rows: FeedRow[],
  communities: Community[],
  say: (line: string) => void,
): Map<string, Community> {
  const active = rows.filter((r) => r.StandardStatus === 'Active');
  const out = filed(active, communities, say);
  const among = filed(rows, communities, () => {});
  for (const r of rows) {
    const community = r.StandardStatus === 'Active' ? undefined : among.get(r.ListingKey);
    if (community) out.set(r.ListingKey, community);
  }
  return out;
}

/** ListingKey → the filmed community the feed files that home under, among `rows`. */
function filed(
  rows: FactsRow[],
  communities: Community[],
  say: (line: string) => void,
): Map<string, Community> {
  const names = JSON.parse(readFileSync(join(here, 'data/community-fmls-names.json'), 'utf8')) as {
    communities: Record<string, string[]>;
    neighbours: Record<string, string[]>;
  };
  const byId = (bySlug: Record<string, string[]>) =>
    new Map(
      communities.flatMap((c) => {
        const list = bySlug[c.slug];
        return list ? [[c.id, list] as const] : [];
      }),
    );
  const aliases = byId(names.communities);
  const neighbours = byId(names.neighbours);
  const byCommunity = rowsByCommunity({ rows, communities, aliases, neighbours });
  const out = new Map<string, Community>();
  for (const community of communities) {
    const own = byCommunity.get(community.id) ?? [];
    const under = [...new Set(own.map((r) => r.SubdivisionName?.trim() ?? ''))].sort();
    say(
      `  ${community.slug}: ${own.length} for sale${own.length > 0 ? ` — ${under.join(' | ')}` : ''}`,
    );
    if (ONLY && community.slug !== ONLY) continue;
    for (const row of own) out.set(row.ListingKey, community);
  }
  return out;
}

/** A photo's pixel size from the start of its file; null when it cannot be read. */
async function photoSize(photoUrl: string): Promise<{ width: number; height: number } | null> {
  try {
    const head = await fetch(photoUrl, { headers: { Range: `bytes=0-${HEADER_BYTES - 1}` } });
    if (!head.ok) return null;
    const size = imageSizeOf(Buffer.from(await head.arrayBuffer()));
    // 206 and no size: the header runs past what was asked for (a long EXIF block).
    if (size || head.status !== 206) return size;
    const whole = await fetch(photoUrl);
    return whole.ok ? imageSizeOf(Buffer.from(await whole.arrayBuffer())) : null;
  } catch {
    return null;
  }
}

/** Every reviewed track in the library, as a home tour's music is chosen from. */
async function bgmCandidates(): Promise<BgmCandidate[]> {
  let state: Partial<BgmState> = {};
  const { data: file } = await sb.storage.from(BGM_BUCKET).download(BGM_STATE_PATH);
  if (file) {
    try {
      state = JSON.parse(await file.text()) as Partial<BgmState>;
    } catch {
      // An unreadable sidecar blocks nothing; the tracks go by their folder.
    }
  }
  const blocked = barredTracks(state);
  const out: BgmCandidate[] = [];
  for (const vibe of BGM_VIBES) {
    const { data } = await sb.storage.from(BGM_BUCKET).list(vibe, { limit: 1000 });
    for (const obj of data ?? []) {
      const path = `${vibe}/${obj.name}`;
      if (!/\.mp3$/i.test(obj.name) || blocked.has(path)) continue;
      out.push({ path, meta: state.meta?.[path] });
    }
  }
  return out;
}

const labelOf = (l: { mls_number: string | null; id?: string }) =>
  `#${l.mls_number ?? '?'}${l.id ? ` (${l.id.slice(0, 8)})` : ''}`;

type ChangedRow = FactsRow & { StandardStatus: string | null; PropertyType: string | null };

async function main() {
  const now = new Date();
  const stamp = now.toISOString();
  const from = await passFrom(now);
  const changed = from
    ? await bridge.selectProperties<ChangedRow>(
        { raw: `BridgeModificationTimestamp gt ${from.toISOString()}` },
        [...FACTS_SELECT, 'StandardStatus', 'PropertyType'],
        pace,
      )
    : null;
  const all = changed
    ? await fmlsListingsOf(changed.map((r) => r.ListingKey))
    : await fmlsListings();
  const live = all.filter((l) => l.status !== 'inactive');
  const byKey = new Map(all.map((l) => [l.source_id, l]));
  console.log(
    `[${stamp}] ${changed ? `${changed.length} changed since ${from?.toISOString()}, ` : ''}${live.length} live FMLS listing(s)${APPLY ? '' : ' — DRY RUN'}`,
  );

  const probe = await bridge.listProperties({ raw: "StandardStatus eq 'Active'" }, 1, 0);
  const activeInFeed = probe['@odata.count'] ?? 0;
  if (activeInFeed < MIN_LIVE_ACTIVE) {
    throw new Error(
      `feed has ${activeInFeed} Active rows (< ${MIN_LIVE_ACTIVE}) — not the live dataset; nothing changed`,
    );
  }

  const liveKeys = new Set(live.map((l) => l.source_id));
  const communities = await filmedCommunities();
  let forSale = new Map<string, Community>();
  if (changed) {
    const fresh = changed.filter(
      (r) =>
        FMLS_KEPT_STATUSES.includes(r.StandardStatus ?? '') &&
        r.PropertyType === 'Residential' &&
        !liveKeys.has(r.ListingKey),
    );
    // Whose a home is depends on the homes around it, so one that may be a
    // filmed community's is filed among every home in the feed, as it would
    // be in a full pass.
    if (filed(fresh, communities, () => {}).size > 0) {
      const keys = new Set(fresh.map((r) => r.ListingKey));
      const among = filedInFeed(await homesInFeed(), communities, () => {});
      forSale = new Map([...among].filter(([k]) => keys.has(k)));
    }
  } else {
    console.log(`  ${communities.length} filmed communities:`);
    forSale = filedInFeed(await homesInFeed(), communities, (line) => console.log(line));
  }
  const incoming = [...forSale.keys()].filter((k) => !liveKeys.has(k));

  // Read everything before writing anything: the answers are judged together.
  let failed = 0;
  const read = new Map<string, BridgeListingRow | null>();
  const wanted = [...liveKeys, ...incoming];
  const batches: string[][] = [];
  for (let i = 0; i < wanted.length; i += KEYS_PER_READ) {
    batches.push(wanted.slice(i, i + KEYS_PER_READ));
  }
  await pooled(batches, WORKERS, async (batch) => {
    try {
      await pace();
      const rows = (await bridge.getPropertiesByKeys(batch)) as unknown as BridgeListingRow[];
      const byListingKey = new Map(rows.map((row) => [row.ListingKey, row]));
      for (const listingKey of batch) read.set(listingKey, byListingKey.get(listingKey) ?? null);
    } catch (e) {
      // These listings stay as they were; the next run reads them again.
      console.error(`  ${batch.length} listings: FAILED — ${e instanceof Error ? e.message : e}`);
      failed += batch.length;
    }
  });
  const liveRead = live.filter((l) => read.has(l.source_id));
  if (liveRead.length > 1 && liveRead.every((l) => !read.get(l.source_id))) {
    throw new Error(
      `all ${liveRead.length} listings read as gone from the feed — wrong dataset, not ${liveRead.length} withdrawals; nothing changed`,
    );
  }

  // Whose gallery is stored from the feed: a live home whose photos already
  // are the feed's, and every home coming in — but not one imported by hand
  // and since withdrawn, whose photos are in Storage.
  const feedGallery = (listingKey: string) => {
    const was = byKey.get(listingKey);
    return !was || was.remote_photos !== null;
  };
  // A photo measured on an earlier run keeps its size.
  const sizes = new Map<string, { width: number; height: number }>();
  for (const l of all) {
    for (const p of remotePhotosOf(l.remote_photos)) {
      if (p.w && p.h) sizes.set(p.url, { width: p.w, height: p.h });
    }
  }
  const galleryOf = (listingKey: string): RemotePhoto[] =>
    galleryFromMedia(read.get(listingKey)?.Media ?? null, sizes);
  if (APPLY) {
    const unmeasured = [
      ...new Set(
        [...read.keys()]
          .filter(feedGallery)
          .flatMap((k) => galleryOf(k).flatMap((p) => (p.w ? [] : [p.url]))),
      ),
    ];
    if (unmeasured.length > 0) console.log(`  measuring ${unmeasured.length} photo(s)`);
    await pooled(unmeasured, PHOTO_WORKERS, async (photoUrl) => {
      const size = await photoSize(photoUrl);
      if (size) sizes.set(photoUrl, size);
    });
  }

  let updated = 0;
  let withdrawn = 0;
  for (const l of liveRead) {
    const row = read.get(l.source_id) ?? null;
    const decision = decideRefresh(row);
    if (decision.action === 'withdraw') {
      console.log(`  ${labelOf(l)}: WITHDRAW — ${decision.reason}`);
      withdrawn++;
    } else {
      const changed = decision.fields.price !== l.price ? ', price changed' : '';
      console.log(`  ${labelOf(l)}: ${row?.StandardStatus}${changed}`);
      updated++;
    }
    if (!APPLY) continue;
    const gallery = feedGallery(l.source_id) ? galleryOf(l.source_id) : [];
    const change =
      decision.action === 'withdraw'
        ? { status: 'inactive' }
        : {
            ...decision.fields,
            status: heldStatus(l.status, row?.StandardStatus ?? null),
            fmls_synced_at: stamp,
            // A gallery the feed hands back empty keeps the one stored.
            ...(gallery.length > 0
              ? { remote_photos: gallery, cover_url: gallery[0]?.url ?? null }
              : {}),
          };
    const { error } = await sb.from('listings').update(change).eq('id', l.id);
    if (error) {
      console.error(`  ${labelOf(l)}: WRITE FAILED — ${error.message}`);
      failed++;
    }
  }

  // The homes coming in. Music is chosen as they are written, each choice
  // counted before the next, so the tracks spread over the homes.
  const candidates = APPLY && incoming.length > 0 ? await bgmCandidates() : [];
  const usage: Record<string, number> = {};
  // The same, within each community: its homes are seen one after another.
  const near = new Map<string, Record<string, number>>();
  const heard = (communityId: string | null, path: string) => {
    usage[path] = (usage[path] ?? 0) + 1;
    if (!communityId) return;
    const own = near.get(communityId) ?? {};
    own[path] = (own[path] ?? 0) + 1;
    near.set(communityId, own);
  };
  const pricesByCity = new Map<string, number[]>();
  const allPrices: number[] = [];
  const counted = (city: string | null, price: number | null) => {
    if (price === null) return;
    allPrices.push(price);
    if (city) pricesByCity.set(city, [...(pricesByCity.get(city) ?? []), price]);
  };
  const playing = changed && incoming.length > 0 ? await liveHeard() : live;
  for (const l of playing) {
    counted(l.city, l.price);
    if (l.bgm_path) heard(l.community_id, l.bgm_path);
  }
  for (const k of incoming) counted(read.get(k)?.City ?? null, read.get(k)?.ListPrice ?? null);

  let added = 0;
  let skipped = 0;
  for (const listingKey of incoming) {
    if (!read.has(listingKey)) continue; // its read failed; counted above
    const row = read.get(listingKey) ?? null;
    const community = forSale.get(listingKey);
    if (!row || !community) continue;
    const label = labelOf({ mls_number: row.ListingId });
    const decision = decideRefresh(row);
    const place = placeFieldsFromBridge(row);
    const was = byKey.get(listingKey);
    const gallery = feedGallery(listingKey) ? galleryOf(listingKey) : null;
    const why =
      decision.action === 'withdraw'
        ? decision.reason
        : !place
          ? 'no street address, city or state'
          : gallery?.length === 0
            ? 'no photo'
            : null;
    if (decision.action === 'withdraw' || !place || why) {
      console.log(`  ${label}: NOT BROUGHT IN — ${why}`);
      skipped++;
      continue;
    }
    console.log(
      `  ${label}: ${was ? 'BACK' : 'NEW'} in ${community.slug}${gallery ? `, ${gallery.length} photo(s)` : ''}`,
    );
    added++;
    if (!APPLY) continue;

    const bgm = homeBgmPath({
      candidates,
      home: { id: listingKey, price: decision.fields.price, yearBuilt: decision.fields.year_built },
      cityPrices: pricesByCity.get(place.city) ?? [],
      allPrices,
      usage,
      near: near.get(was?.community_id ?? community.id) ?? {},
      incumbent: was?.bgm_path ?? null,
    });
    if (bgm) heard(was?.community_id ?? community.id, bgm);
    const fields = {
      ...decision.fields,
      fmls_synced_at: stamp,
      // Brought in, or back: what it was before says nothing of now.
      status: heldStatus(null, row.StandardStatus),
      bgm_path: bgm,
      ...(gallery ? { remote_photos: gallery, cover_url: gallery[0]?.url ?? null } : {}),
    };
    let error: { message: string } | null = null;
    if (was) {
      // Where it is and the community it is on stay as first written.
      ({ error } = await sb.from('listings').update(fields).eq('id', was.id));
    } else {
      const base = slugify(`${place.address} ${row.ListingId}`, { fallback: 'listing' });
      for (let attempt = 0; attempt < 5; attempt++) {
        const res = await sb.from('listings').insert({
          ...place,
          ...fields,
          slug: nextCandidate(base, attempt),
          source: 'fmls_bridge',
          source_id: listingKey,
          published_at: stamp,
          community_id: community.id,
          // Linked by the feed's subdivision name, not by the point — and the
          // relink script leaves a 'manual' link alone.
          community_match: 'manual',
        });
        error = res.error;
        // 23505: the slug is taken; the next candidate is tried.
        if (res.error?.code !== '23505') break;
      }
    }
    if (error) {
      console.error(`  ${label}: WRITE FAILED — ${error.message}`);
      failed++;
    }
  }
  console.log(
    `  done: ${updated} updated, ${withdrawn} withdrawn, ${added} brought in, ${skipped} not brought in, ${failed} failed`,
  );
  if (APPLY && !ONLY) {
    // Changes that failed are asked for again by the next pass. A full pass
    // that left some homes unread is made again in an hour, not in five minutes:
    // one row that can never be written must not have everything read all day.
    if (!changed) {
      const again = new Date(now.getTime() - FULL_EVERY_MS + RETRY_FULL_MS).toISOString();
      await savePass({ [STATE.any]: stamp, [STATE.full]: failed > 0 ? again : stamp });
    } else if (failed === 0) {
      await savePass({ [STATE.any]: stamp });
    }
  }
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
