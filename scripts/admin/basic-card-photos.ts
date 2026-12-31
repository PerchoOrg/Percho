/**
 * The photographs of basic cards: for every place with sales and no film on
 * show, three to five, kept in `basic_card_photos` (phase1542). Which ones, and
 * why, is `apps/web/lib/basic-cards/photos.ts`; this is the I/O.
 *
 * A community: up to five of its FMLS galleries as numbered sheets, stopping
 * once there is enough; the few chosen looked at once more; landmarks near by,
 * from the photographs the film pipeline holds, for the rest. About $0.002.
 * A city: the landmarks held within four miles, else Google's. A metro area:
 * Google's. About $0.09 where Google is asked.
 *
 * A place that has its photographs is passed over, so a run that stopped is
 * started again by the same command. `--again` makes them anew.
 *
 *   pnpm --filter @percho/web card:photos --level community --limit 20 --dry
 *   pnpm --filter @percho/web card:photos --level community
 *   pnpm --filter @percho/web card:photos --level city hogansville-ga --again
 *   pnpm --filter @percho/web card:photos --level area
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { geminiGenerate } from '../../apps/web/lib/ai/gemini.js';
import { FRAME_READ, frameOf } from '../../apps/web/lib/basic-cards/frame.js';
import {
  ASKED,
  AT_LEAST,
  AT_MOST,
  type Checked,
  type Found,
  type Gallery,
  LANDMARK_TYPES,
  type Landmark,
  MAX_SHEETS,
  type Verdict,
  checkPrompt,
  enough,
  forSheet,
  landmarkPhotoOk,
  likeliestFirst,
  miles,
  nearestLandmarks,
  ownPhotos,
  passes,
  readCheck,
  readSheet,
  sheetPrompt,
  shortlist,
} from '../../apps/web/lib/basic-cards/photos.js';
import { BridgeClient } from '../../apps/web/lib/mls/bridge-client.js';
import { batchWait } from '../../apps/web/lib/mls/feed-allowance.js';
import type { ResoProperty } from '../../apps/web/lib/mls/reso-types.js';
import {
  type PlaceResult,
  fetchPhotoBinary,
  searchText,
} from '../../apps/web/lib/poi/google-places.js';
import {
  isOfCommunity,
  subdivisionKeys,
  subdivisionsFilter,
} from '../../apps/web/lib/poi/tour-steps/listing-galleries.js';
import type { Database, Json } from '../../apps/web/lib/supabase/database.types.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { extractJsonObject } from '../../apps/web/lib/utils/extract-json.js';

const ARGS = process.argv.slice(2);
const flag = (name: string) => ARGS.includes(`--${name}`);
const value = (name: string) => {
  const i = ARGS.indexOf(`--${name}`);
  return i < 0 ? undefined : ARGS[i + 1];
};
const LEVEL = value('level');
const LIMIT = Number(value('limit') ?? Number.POSITIVE_INFINITY);
const DRY = flag('dry');
const AGAIN = flag('again');
const SLUGS = ARGS.filter(
  (a, i) => !a.startsWith('--') && !['--level', '--limit'].includes(ARGS[i - 1] ?? ''),
);

const MODEL = 'gemini-3.1-flash-lite';
const BUCKET = 'listing-photos';
/** Communities worked on beside each other. The feed's own pace is `FEED_GAP_MS`. */
const AT_ONCE = 12;
/**
 * 2,400 requests an hour, half of the 5,000 the feed answers in one: the rest
 * is for the addresses buyers look up and the other jobs. At a request every
 * 300 ms the first run used the hour up and was refused from there on, and so
 * was everyone else (2026-12-30).
 */
const FEED_GAP_MS = 1500;
const GALLERIES_READ = 100;
/** A city's own landmarks stand this near its centre; a metro area's, and Google's answers, further. */
const CITY_MILES = 4;
const GOOGLE_MILES = { city: 8, area: 45 } as const;

// A workspace worktree has no .env.local of its own: the reference worktree's is read.
for (const file of [
  join(process.cwd(), '../../.env.local'),
  join(homedir(), 'Workspace', 'Percho', '.env.local'),
]) {
  if (!existsSync(file)) continue;
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, v] = m;
    if (name && v !== undefined && !process.env[name]) {
      process.env[name] = v.trim().replace(/^["']|["']$/g, '');
    }
  }
}

type Row = Database['public']['Tables']['basic_card_photos']['Insert'];
type Draft = Omit<Row, 'community_id' | 'city_id' | 'metro_area_id' | 'position' | 'asked'>;
type PlacePhoto = NonNullable<PlaceResult['photos']>[number];
type Owner = 'community_id' | 'city_id' | 'metro_area_id';
interface Place {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string;
  lat: number;
  lng: number;
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required.');
const sb = createClient<Database>(url, serviceKey, { auth: { persistSession: false } });
const feed = new BridgeClient();

let nextFeed = 0;
let restSaid = 0;
/** Waits while the feed's hour, or the refresh's, belongs to the others. */
async function feedTurn() {
  for (let ms = 1; ms > 0; ) {
    ms = batchWait(new Date(), feed.allowance);
    if (ms > 0) {
      if (Date.now() > restSaid) {
        restSaid = Date.now() + ms;
        console.log(`the feed is the others' for ${Math.ceil(ms / 60_000)} min`);
      }
      await new Promise((r) => setTimeout(r, ms + 1_000));
    }
  }
  const at = Math.max(Date.now(), nextFeed);
  nextFeed = at + FEED_GAP_MS;
  await new Promise((r) => setTimeout(r, at - Date.now()));
}

async function bytesOf(from: string): Promise<Buffer | null> {
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(from, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status === 404 || res.status === 403) return null;
    } catch {
      // asked once more
    }
  }
  return null;
}

/** Photographs side by side, each with its number: what one ask reads. A photograph that could not be had leaves its number empty. */
async function contactSheet(
  photos: readonly (Buffer | null)[],
  size: { cols: number; w: number; h: number },
): Promise<{ image: Buffer; shown: number }> {
  const { cols, w, h } = size;
  const cells = await Promise.all(
    photos.map(async (b, i) => {
      if (!b) return [];
      const left = (i % cols) * w;
      const top = Math.floor(i / cols) * h;
      try {
        const small = await sharp(b)
          .resize(w - 4, h - 4, { fit: 'cover' })
          .toBuffer();
        const n = Buffer.from(
          `<svg width="44" height="28"><rect width="44" height="28" fill="#fff"/><text x="22" y="21" font-size="21" font-weight="700" font-family="Helvetica" text-anchor="middle">${i + 1}</text></svg>`,
        );
        return [
          { input: small, left, top },
          { input: n, left, top },
        ];
      } catch {
        return [];
      }
    }),
  );
  const image = await sharp({
    create: {
      width: cols * w,
      height: Math.ceil(photos.length / cols) * h,
      channels: 3,
      background: '#fff',
    },
  })
    .composite(cells.flat())
    .jpeg({ quality: 84 })
    .toBuffer();
  return { image, shown: cells.filter((c) => c.length > 0).length };
}

async function look(image: Buffer, prompt: string, label: string): Promise<unknown> {
  const res = await geminiGenerate(
    MODEL,
    {
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'image/jpeg', data: image.toString('base64') } },
            { text: prompt },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: 1200,
        temperature: 0,
        mediaResolution: 'MEDIA_RESOLUTION_HIGH',
      },
    },
    { label, retries: 4 },
  );
  if (!res.ok) throw new Error(`${label}: ${res.status} ${res.body.slice(0, 160)}`);
  try {
    return JSON.parse(extractJsonObject(res.text ?? '') ?? '{}');
  } catch {
    // One unreadable answer is one sheet with nothing on it.
    return {};
  }
}

async function check(what: string, photos: readonly Buffer[]): Promise<(Verdict | null)[]> {
  if (photos.length === 0) return [];
  const { image } = await contactSheet(photos, {
    cols: Math.min(photos.length, 3),
    w: 512,
    h: 342,
  });
  return readCheck(
    await look(image, checkPrompt(what, photos.length), 'basic card check'),
    photos.length,
  );
}

type FeedRow = Pick<
  ResoProperty,
  | 'ListingKey'
  | 'ListingId'
  | 'ListOfficeName'
  | 'StreetNumber'
  | 'StreetName'
  | 'SubdivisionName'
  | 'Latitude'
  | 'Longitude'
  | 'Media'
> & { ListingContractDate?: string | null; CommunityFeatures?: string[] | string | null };
const SELECT = [
  'ListingKey',
  'ListingId',
  'ListOfficeName',
  'StreetNumber',
  'StreetName',
  'SubdivisionName',
  'Latitude',
  'Longitude',
  'ListingContractDate',
  'CommunityFeatures',
  'Media',
];

/** The community's own photographs, each with its bytes. */
async function own(p: Place, feedNames: readonly string[]) {
  const keys = subdivisionKeys(p.name, feedNames);
  await feedTurn();
  const rows = await feed.findProperties<FeedRow>(
    { raw: subdivisionsFilter(p.name, keys, p) },
    SELECT,
    GALLERIES_READ,
    'ListingContractDate desc',
  );
  const galleries = rows
    .filter((r) => isOfCommunity(r, keys, p))
    .map(
      (r): Gallery => ({
        id: r.ListingId ?? r.ListingKey,
        date: r.ListingContractDate ?? null,
        office: r.ListOfficeName ?? null,
        address: [r.StreetNumber, r.StreetName].filter(Boolean).join(' '),
        features: String(r.CommunityFeatures ?? ''),
        shots: (r.Media ?? [])
          .filter((m) => m.MediaURL && (m.MediaCategory ?? 'Photo') === 'Photo')
          .map((m) => ({ url: m.MediaURL, order: m.Order ?? 0, label: m.ImageOf ?? null })),
      }),
    );
  const found: Found[] = [];
  let sheets = 0;
  for (const g of likeliestFirst(galleries).slice(0, MAX_SHEETS)) {
    const shots = forSheet(g.shots);
    const { image, shown } = await contactSheet(
      await Promise.all(shots.map((s) => bytesOf(s.url))),
      { cols: 6, w: 256, h: 171 },
    );
    if (shown === 0) continue;
    sheets += 1;
    const prompt = sheetPrompt(p.name, p.city, shots.length);
    found.push(...readSheet(await look(image, prompt, 'basic card sheet'), shots, g));
    if (enough(found)) break;
  }
  const picked = await Promise.all(
    shortlist(p.name, found, galleries).map(async (f) => ({ f, b: await bytesOf(f.shot.url) })),
  );
  const had = picked.flatMap(({ f, b }) => (b ? [{ f, b }] : []));
  const verdicts = await check(
    `the community "${p.name}" in Georgia`,
    had.map((x) => x.b),
  );
  const kept = ownPhotos(
    had.map((x) => x.f),
    verdicts,
  );
  return {
    listings: galleries.length,
    sheets,
    photos: kept.map((k) => ({ k, b: had.find((x) => x.f.shot.url === k.shot.url)?.b as Buffer })),
  };
}

/** The photograph without the plain bands its gallery padded it out with. */
async function unframed(bytes: Buffer): Promise<Buffer> {
  const grey = await sharp(bytes)
    .resize(FRAME_READ, FRAME_READ, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer();
  const cut = frameOf(grey);
  const { width, height } = await sharp(bytes).metadata();
  if (!cut || !width || !height) return bytes;
  const left = Math.round(cut.x * width);
  const top = Math.round(cut.y * height);
  return sharp(bytes)
    .extract({ left, top, width: width - 2 * left, height: height - 2 * top })
    .jpeg({ quality: 92 })
    .toBuffer();
}

async function store(path: string, bytes: Buffer): Promise<string> {
  const { error } = await sb.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw new Error(`upload: ${error.message}`);
  return path;
}

const fromLibrary = (l: Landmark & { miles: number }): Draft => ({
  source: 'library',
  kind: 'landmark',
  name: l.name,
  miles: Number(l.miles.toFixed(2)),
  poi_photo_id: l.photoId,
});

/** Where the rows a reviewer has marked are kept when a place is picked again, past those picked. */
const OFF_FROM = 50;

/**
 * What a reviewer took off a place's card (`out_at`) or made its cover
 * (`cover_at`): a landmark by its name, a listing's photograph by its file.
 * Their rows stay when the place is picked again, so they are not found anew.
 */
async function marked(owner: Owner, id: string): Promise<Set<string>> {
  if (!AGAIN) return new Set();
  const { data, error } = await sb
    .from('basic_card_photos')
    .select('name, storage_path')
    .eq(owner, id)
    .or('out_at.not.is.null,cover_at.not.is.null');
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((r) => r.name ?? r.storage_path ?? ''));
}

async function keep(owner: Owner, id: string, drafts: readonly Draft[]) {
  if (DRY) return;
  if (AGAIN) {
    const { error } = await sb
      .from('basic_card_photos')
      .delete()
      .eq(owner, id)
      .is('out_at', null)
      .is('cover_at', null);
    if (error) throw new Error(error.message);
    const { data, error: read } = await sb
      .from('basic_card_photos')
      .select('id, position')
      .eq(owner, id)
      .order('position', { ascending: false });
    if (read) throw new Error(read.message);
    let next = Math.max(OFF_FROM, (data?.[0]?.position ?? 0) + 1);
    for (const r of (data ?? []).filter((x) => x.position < OFF_FROM)) {
      const { error: moved } = await sb
        .from('basic_card_photos')
        .update({ position: next++ })
        .eq('id', r.id);
      if (moved) throw new Error(moved.message);
    }
  }
  const { error } = await sb.from('basic_card_photos').insert(
    // Every row with every column any of them has: the client fills what a row lacks with null.
    drafts.map((d, position): Row => ({ detail: {}, ...d, [owner]: id, position, asked: ASKED })),
  );
  if (error) throw new Error(error.message);
}

/** The community's own, stored and ready for its rows. */
async function ownDrafts(p: Place, feedNames: readonly string[]) {
  const mine = await own(p, feedNames);
  const drafts = await Promise.all(
    mine.photos.map(async ({ k, b }: { k: Checked; b: Buffer }): Promise<Draft> => {
      const path = `basic-cards/community/${p.id}/${k.listing}-${k.shot.order}.jpg`;
      return {
        source: 'fmls',
        kind: k.kind,
        storage_path: DRY ? path : await store(path, await unframed(b)),
        credit: k.office,
        detail: {
          listing: k.listing,
          order: k.shot.order,
          image_of: k.shot.label,
          sign: k.sign,
          appeal: k.appeal,
        },
      };
    }),
  );
  return { drafts, listings: mine.listings, sheets: mine.sheets };
}

/**
 * One community filed as many rows — a county's plats: "Hidden Hills Unit
 * 11-d", "-e", "17-a" — has the same sales under the same names in the feed,
 * and is looked at once: 2,083 of the 9,098 rows with sales are such, of 833
 * communities (2026-12-30).
 */
const looked = new Map<string, ReturnType<typeof ownDrafts>>();

async function community(
  p: Place,
  feedNames: readonly string[],
  sales: number,
  landmarks: readonly Landmark[],
) {
  // A place with no name in the feed is like no other: its own name is what it is looked up by.
  const key = feedNames.length > 0 ? `${[...feedNames].sort().join('|')} ${sales}` : p.id;
  const before = looked.get(key);
  const looking = before ?? ownDrafts(p, feedNames);
  looked.set(key, looking);
  const mine = await looking;
  const off = await marked('community_id', p.id);
  const kept = mine.drafts.filter((d) => !off.has(d.storage_path ?? ''));
  const others = landmarks.filter((l) => !off.has(l.name));
  const drafts = [...kept, ...nearestLandmarks(p, others, AT_LEAST - kept.length).map(fromLibrary)];
  if (drafts.length === 0) throw new Error('no photograph at all');
  await keep('community_id', p.id, drafts);
  const how = before ? 'as its other row' : `${mine.sheets} sheets`;
  return `${kept.length} own of ${mine.listings} listings, ${how} · ${drafts
    .map((d) => (d.source === 'fmls' ? d.kind : `${d.name} ${d.miles} mi`))
    .join(', ')}`;
}

/** Google's landmarks of a city or a metro area: up to four places, two photographs of each read, one kept of each while there are enough. */
async function google(p: Place, level: 'city' | 'area', off: Set<string>): Promise<Draft[]> {
  const where = `${p.name}, ${p.state}`;
  const reach = GOOGLE_MILES[level];
  const near = { center: p, radiusMeters: reach * 1609 };
  const usable = (h: PlaceResult) => {
    const types = [h.primaryType, ...(h.types ?? [])].filter((t): t is string => !!t);
    return (
      !off.has(h.displayName.text) &&
      !!h.photos?.length &&
      !!h.location &&
      miles(p, { lat: h.location.latitude, lng: h.location.longitude }) <= reach &&
      types.some((t) => LANDMARK_TYPES.has(t)) &&
      !types.some((t) =>
        ['church', 'place_of_worship', 'school', 'store', 'restaurant', 'lodging'].includes(t),
      )
    );
  };
  const asks =
    level === 'area'
      ? [
          `famous landmarks of ${where}`,
          `museums and parks in ${where}`,
          `historic places in ${where}`,
        ]
      : [`landmarks and parks in ${where}`];
  const seen = new Set<string>();
  const good: { h: PlaceResult; x: PlacePhoto; b: Buffer; v: Verdict }[] = [];
  for (const ask of asks) {
    // Asked again only while there are not three places with a photograph that passes.
    if (new Set(good.map((g) => g.h.id)).size >= AT_LEAST) break;
    const places = (await searchText(ask, near))
      .filter((h) => usable(h) && !seen.has(h.id))
      .slice(0, 4);
    for (const h of places) seen.add(h.id);
    const got = await Promise.all(
      places.flatMap((h) =>
        (h.photos ?? [])
          .filter((x) => Math.min(x.widthPx ?? 0, x.heightPx ?? 0) >= 1000)
          .slice(0, 2)
          .map(async (x) => {
            const blob = await fetchPhotoBinary(x.name, { maxHeightPx: 1600, maxWidthPx: 1600 });
            return { h, x, b: blob.bytes };
          }),
      ),
    );
    const verdicts = await check(
      where,
      got.map((g) => g.b),
    );
    for (const [i, g] of got.entries()) {
      const v = verdicts[i] ?? null;
      if (passes(v)) good.push({ ...g, v });
    }
  }
  good.sort((a, b) => b.v.appeal - a.v.appeal);
  // One of each place first, a second only to make up the number.
  const first = good.filter((g, i) => good.findIndex((x) => x.h.id === g.h.id) === i);
  const chosen = [...first, ...good.filter((g) => !first.includes(g))].slice(
    0,
    Math.max(AT_LEAST, Math.min(first.length, AT_MOST)),
  );
  return Promise.all(
    chosen.map(async (g, i): Promise<Draft> => {
      const path = `basic-cards/${level}/${p.id}/${g.h.id}-${i}.jpg`;
      const at = { lat: g.h.location?.latitude ?? p.lat, lng: g.h.location?.longitude ?? p.lng };
      return {
        source: 'google',
        kind: 'landmark',
        name: g.h.displayName.text,
        miles: Number(miles(p, at).toFixed(2)),
        storage_path: DRY ? path : await store(path, g.b),
        credit: g.x.authorAttributions?.[0]?.displayName ?? null,
        detail: {
          place: g.h.id,
          photo: g.x.name,
          author: (g.x.authorAttributions?.[0] ?? null) as Json,
          appeal: g.v.appeal,
        },
      };
    }),
  );
}

async function city(p: Place, held: readonly Landmark[]) {
  const off = await marked('city_id', p.id);
  const landmarks = held.filter((l) => !off.has(l.name));
  let drafts = nearestLandmarks(p, landmarks, 4, CITY_MILES).map(fromLibrary);
  if (drafts.length < AT_LEAST) {
    const asked = await google(p, 'city', off);
    // What stands in the city itself before what the library has round it, and each place once.
    drafts = [...asked, ...drafts]
      .filter((d, i, all) => all.findIndex((x) => x.name === d.name) === i)
      .slice(0, AT_MOST);
    const names = new Set(drafts.map((d) => d.name));
    for (const l of nearestLandmarks(p, landmarks, 6)) {
      if (drafts.length >= AT_LEAST) break;
      if (!names.has(l.name)) drafts.push(fromLibrary(l));
    }
  }
  if (drafts.length === 0) throw new Error('no photograph at all');
  await keep('city_id', p.id, drafts);
  return drafts.map((d) => `${d.name} ${d.miles} mi (${d.source})`).join(', ');
}

async function area(p: Place) {
  const drafts = await google(p, 'area', await marked('metro_area_id', p.id));
  if (drafts.length === 0) throw new Error('no photograph at all');
  await keep('metro_area_id', p.id, drafts);
  return drafts.map((d) => `${d.name} ${d.miles} mi`).join(', ');
}

/** The landmarks the film pipeline holds a good photograph of, the best of each. */
async function readLandmarks(): Promise<Landmark[]> {
  const pois = (
    await readAllPages((from, to) =>
      sb
        .from('pois')
        .select('id, display_name, primary_type, location, user_ratings_total, google_place_id')
        .in('primary_type', [...LANDMARK_TYPES])
        .order('id')
        .range(from, to),
    )
  ).filter((p) => !p.google_place_id?.startsWith('percho:community'));
  const best = new Map<string, { id: string; approved: boolean; score: number }>();
  for (let i = 0; i < pois.length; i += 80) {
    const ids = pois.slice(i, i + 80).map((p) => p.id);
    const photos = await readAllPages((from, to) =>
      sb
        .from('poi_photos')
        .select('id, poi_id, status, source, ai_score, ai_tags, width_px, height_px')
        .in('poi_id', ids)
        .in('status', ['approved', 'pending'])
        .order('id')
        .range(from, to),
    );
    for (const x of photos) {
      if (!landmarkPhotoOk(x)) continue;
      const it = { id: x.id, approved: x.status === 'approved', score: x.ai_score ?? 0 };
      const was = best.get(x.poi_id);
      if (
        !was ||
        Number(it.approved) - Number(was.approved) > 0 ||
        (it.approved === was.approved && it.score > was.score)
      )
        best.set(x.poi_id, it);
    }
  }
  return pois.flatMap((p) => {
    const photo = best.get(p.id);
    // A Postgres point: "(lng,lat)".
    const at = /^\(([-\d.]+),([-\d.]+)\)$/.exec(String(p.location ?? ''));
    if (!photo || !at) return [];
    return [
      {
        name: p.display_name,
        type: p.primary_type ?? '',
        lat: Number(at[2]),
        lng: Number(at[1]),
        ratings: p.user_ratings_total ?? 0,
        photoId: photo.id,
      },
    ];
  });
}

/** The places of a level with no film on show, those that sell most first. */
async function wanted(level: 'community' | 'city' | 'area') {
  const boards = await readAllPages((from, to) =>
    sb
      .from('film_boards')
      .select('community_id, city_id, metro_area_id')
      .eq('state', 'show')
      .order('id')
      .range(from, to),
  );
  const have = new Set<string>();
  if (!AGAIN && !DRY) {
    for (const r of await readAllPages((from, to) =>
      sb
        .from('basic_card_photos')
        .select('community_id, city_id, metro_area_id')
        .eq('position', 0)
        .order('id')
        .range(from, to),
    ))
      have.add(r.community_id ?? r.city_id ?? r.metro_area_id ?? '');
  }
  const names = new Map<string, string[]>();
  const sales = new Map<string, number>();
  let rows: {
    id: string;
    slug: string;
    name: string;
    city: string | null;
    state: string;
    lat: number | null;
    lng: number | null;
  }[];
  if (level === 'community') {
    for (const f of await readAllPages((from, to) =>
      sb
        .from('community_home_facts')
        .select('community_id, sales, fmls_names')
        .order('community_id')
        .range(from, to),
    )) {
      if (f.sales < 1) continue;
      sales.set(f.community_id, f.sales);
      names.set(f.community_id, f.fmls_names);
    }
    rows = (
      await readAllPages((from, to) =>
        sb
          .from('communities')
          .select('id, slug, name, city, state, lat, lng')
          .order('id')
          .range(from, to),
      )
    )
      // One asked for by name is made though nothing sold there: landmarks near by.
      .filter((c) => sales.has(c.id) || SLUGS.includes(c.slug))
      .sort((a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0));
  } else if (level === 'city') {
    rows = (
      await readAllPages((from, to) =>
        sb.from('cities').select('id, slug, name, state, lat, lng').order('id').range(from, to),
      )
    )
      .filter((c) => !c.slug.endsWith('-preview'))
      .map((c) => ({ ...c, city: null }));
  } else {
    rows = (
      await readAllPages((from, to) =>
        sb
          .from('metro_areas')
          .select('id, slug, name, core_city, state, lat, lng')
          .order('id')
          .range(from, to),
      )
    ).map((a) => ({ ...a, name: a.core_city ?? a.name, city: null }));
  }
  const shown = new Set(boards.map((b) => b.community_id ?? b.city_id ?? b.metro_area_id));
  const places = rows
    .filter((r) => (SLUGS.length > 0 ? SLUGS.includes(r.slug) : !shown.has(r.id)))
    .filter((r) => !have.has(r.id))
    .flatMap((r): Place[] =>
      r.lat === null || r.lng === null ? [] : [{ ...r, lat: r.lat, lng: r.lng }],
    )
    .slice(0, LIMIT);
  return { places, names, sales };
}

async function main() {
  if (LEVEL !== 'community' && LEVEL !== 'city' && LEVEL !== 'area') {
    console.error(
      'Usage: card:photos --level community|city|area [slug …] [--limit n] [--again] [--dry]',
    );
    process.exit(1);
  }
  const [{ places, names, sales }, landmarks] = await Promise.all([
    wanted(LEVEL),
    LEVEL === 'area' ? [] : readLandmarks(),
  ]);
  console.log(`${places.length} to make, ${landmarks.length} landmarks held`);
  const queue = [...places];
  const failed: string[] = [];
  let done = 0;
  const started = Date.now();
  await Promise.all(
    Array.from({ length: LEVEL === 'community' ? AT_ONCE : 4 }, async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        try {
          const said =
            LEVEL === 'community'
              ? await community(p, names.get(p.id) ?? [], sales.get(p.id) ?? 0, landmarks)
              : LEVEL === 'city'
                ? await city(p, landmarks)
                : await area(p);
          done += 1;
          console.log(`${p.slug}: ${said}`);
        } catch (err) {
          failed.push(p.slug);
          console.warn(`${p.slug}: FAILED ${err instanceof Error ? err.message : err}`);
        }
      }
    }),
  );
  console.log(`${done} made, ${Math.round((Date.now() - started) / 1000)} s`);
  if (failed.length > 0) throw new Error(`${failed.length} not made: ${failed.join(' ')}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
