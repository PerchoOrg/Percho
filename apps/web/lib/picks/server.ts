/**
 * Community Picks (phase888) — the reads and writes behind the agent's routes
 * (`/api/mobile/agent/picks*`), the client's page (`/p/[code]`) and its
 * routes (`/api/picks/[code]/*`). The rules are `./rules.ts`.
 *
 * Owner, 2026-12-10, on `/demos/client-picks-v2`: 「可以」, Community Picks,
 * and 「agent subscribe 有更新再给clients发 也可以client自己订阅 现在免费」 —
 * new homes are the agent's to send; a client may also follow the list by
 * email.
 *
 * Every read here is uncached: a heart the client gave a minute ago must be on
 * the agent's screen.
 */
import type { AgentRow } from '@/lib/agent-films/server';
import { agentCard, agentOf } from '@/lib/agent-films/server';
import { basisWords, briefWords, homeFreshness, homeTags } from '@/lib/buyer-briefs/page';
import { limitsRing } from '@/lib/cities/region';
import { fetchCityAround, fetchCommunityAround } from '@/lib/communities/around';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { findCommunities } from '@/lib/feed/finder';
import { fetchCityGeoUnits } from '@/lib/feed/geo-units';
import { loadCatalogue } from '@/lib/feed/ranked/catalogue';
import { streamManifestUrl, streamPosterUrl } from '@/lib/feed/vertical-videos';
import { homeCommunityOf, liveHomeOf } from '@/lib/listings/live-homes';
import { remotePhotosOf } from '@/lib/listings/remote-photos';
import { tellOfAnswers, tellOfPicks } from '@/lib/messages/notify';
import { type ListName, type ThreadList, clientKey } from '@/lib/messages/rules';
import { adoptWaiting, hasWaiting, waitingFor } from '@/lib/messages/waiting';
import { siteOrigin } from '@/lib/share/app-links';
import { fetchSiteData } from '@/lib/site/data';
import type { Database, Json } from '@/lib/supabase/database.types';
import { readByIds } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { photoPublicUrl } from '@/lib/supabase/storage';
import { type BriefBlock, pickBriefOf } from '@/lib/zod/buyer-brief';
import { type PickEvent, type PickFilters, storedFilters } from '@/lib/zod/community-picks';
import type { FinderKind } from '@percho/shared/finder';
import type { HomeCommunity, LiveHome } from '@percho/shared/finder-homes';
import { tourFigures } from '@percho/shared/glance';
import { type Lang, isLang } from '@percho/shared/lang';
import {
  PASS_REASONS,
  PASS_REASON_WORDS,
  type PersonSaid,
  letterNote,
  letterTitle,
  linkTitle,
} from '@percho/shared/picks';
import { type PickExplore, shapeExplore } from './explore';
import type { MailAnswer } from './mail';
import {
  type HeldRow,
  type OnLink,
  PICK_COLUMNS,
  type PickRow,
  type Visitor,
  claim,
  claimName,
  everyoneOn,
  handOn,
  insertPick,
  keepHeart,
  openByCode,
  ownList,
  pickByCode,
  standingAt,
} from './people';
import {
  type BuyerPick,
  asksMoreThanPrice,
  asksNothing,
  buyerPicks,
  criteriaWords,
  fitsList,
  homeFitsFilters,
  newHomes,
  pickUrl,
  verdictOf,
  withAdded,
} from './rules';
import { sayExplore } from './say';
import { ANYONE, type NameToClaim, type Standing, namesWords } from './who';

type ReactionRow = Database['public']['Tables']['community_pick_reactions']['Row'];

export type PickFilm = { url: string; poster: string; seconds: number | null };

/** Every filmed community, at the widest stage: an agent picks from all of them. */
const AGENT_STAGE = 4;

// ─── Communities and homes ───────────────────────────────────────────────────

export type PickTile = {
  /** A city (phase916; owner: 「city 选1」) is a pick as a community is: its film, figures and answers. */
  kind: 'community' | 'city';
  id: string;
  slug: string;
  name: string;
  /** "Suwanee, GA" */
  place: string;
  cover: string;
  /** The card's median price, "$538K"; null when the card has none. */
  price: string | null;
  /** The card's other figures: "1996 year built", "Top-rated schools". */
  facts: string[];
  /** What homes there sold between (phase1127), as Search's tiles print it; null for a city. */
  priceRange: { lo: number; hi: number } | null;
  /** Active homes there that answer the list's conditions; a city counts none. */
  homes: number;
  /** All Active homes there. */
  homesAll: number;
  /**
   * Its tour, as the app plays it (phase908: the agent's in-app preview plays
   * it), and how long it runs where that is known (phase1071).
   */
  film: PickFilm | null;
  /** Where a community is, for the page's map of its picks (phase1063); null for a city. */
  at: { lat: number; lng: number } | null;
  /** What its association asks a month at the middle sale, where the feed says; null for a city. */
  duesMonthly: number | null;
};

export type PickHome = {
  id: string;
  communityId: string;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  address: string | null;
  photo: string | null;
  mls: string | null;
  /** The listing brokerage — FMLS wants it beside every home. */
  office: string | null;
  /** When the FMLS feed last carried it, for the FMLS line. */
  updatedAt: string | null;
  /** The site's page for it, `/v/fmls/<id>`; null for a home not from the feed. */
  path: string | null;
  listedAt: string;
  /** FMLS's own word, "Pending" (`fmlsStatusLabel`): the row stays 'active' under contract. */
  status: string | null;
  /** What a buyer's brief is asked of (phase1063): the year built, and the listing's own word on its state and its schools. */
  built: number | null;
  condition: string[];
  high: string | null;
  middle: string | null;
  /** One level by the listing's word; its association — none, or what it asks a month where known. */
  oneLevel: boolean;
  hoa: { none: boolean; monthly: number | null } | null;
  /** As Filters read it, and what is usual in its community (phase1653). */
  live: LiveHome | null;
  of: HomeCommunity & { county: string | null };
};

/** A stored home's association, read safely: none by the listing's word, or its dues by the month. */
function hoaOf(value: Json): PickHome['hoa'] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const annual = value.annualUsd;
  return {
    none: value.none === true,
    monthly: typeof annual === 'number' && annual > 0 ? annual / 12 : null,
  };
}

const pointOf = (c: { lat?: number | undefined; lng?: number | undefined }) =>
  c.lat !== undefined && c.lng !== undefined ? { lat: c.lat, lng: c.lng } : null;

/** The Active homes in these communities, cheapest first. */
export async function activeHomes(communityIds: readonly string[]): Promise<PickHome[]> {
  if (communityIds.length === 0) return [];
  const db = createUncachedServiceClient();
  // Every filmed community at once is past PostgREST's 1000 rows (step 2 of Send
  // picks, unfiltered): one read lost the dearest homes, and their tiles said none.
  const rows = await readByIds(communityIds, (batch, from, to) =>
    db
      .from('listings')
      .select(
        'id, community_id, price, beds, baths, sqft, address, mls_number, external_office, remote_photos, cover_url, created_at, fmls_synced_at, source, source_id, year_built, status, lot_size, high:home_details->schools->>high, middle:home_details->schools->>middle, condition:home_details->features->condition, stories:home_details->features->stories, hoa:home_details->hoa, kind:home_details->kind, main_beds:home_details->levels->main->beds, basement:home_details->features->basement, garage:home_details->garageSpaces, private_pool:home_details->privatePool, pool:home_details->features->pool, shared:home_details->communityFeatures, state:home_details->>status, place:communities(county, home_facts:profile->homeFacts, facts:community_home_facts(search_amenities))',
      )
      .in('community_id', batch)
      .eq('status', 'active')
      .order('id')
      .range(from, to),
  );
  // Read a batch of communities at a time (phase1284), so put in order here.
  const cost = (r: { price: number | null }) => r.price ?? Number.POSITIVE_INFINITY;
  rows.sort((a, b) =>
    cost(a) === cost(b) ? a.id.localeCompare(b.id) : cost(a) < cost(b) ? -1 : 1,
  );
  // Homes copied into Storage (the first hand-imported few) have photo rows
  // and no feed URLs; read the first photo of those.
  const bare = rows.filter((r) => remotePhotosOf(r.remote_photos).length === 0 && !r.cover_url);
  const firstPhoto = new Map<string, string>();
  if (bare.length > 0) {
    const { data: photos } = await db
      .from('listing_photos')
      .select('listing_id, storage_path, sort_order')
      .in(
        'listing_id',
        bare.map((r) => r.id),
      )
      .order('sort_order', { ascending: true });
    for (const p of photos ?? []) {
      if (!firstPhoto.has(p.listing_id))
        firstPhoto.set(p.listing_id, photoPublicUrl(p.storage_path));
    }
  }
  return rows.flatMap((r) => {
    return r.community_id
      ? [
          {
            id: r.id,
            communityId: r.community_id,
            price: r.price,
            beds: r.beds,
            baths: r.baths,
            sqft: r.sqft,
            address: r.address,
            photo:
              remotePhotosOf(r.remote_photos)[0]?.url ??
              r.cover_url ??
              firstPhoto.get(r.id) ??
              null,
            mls: r.mls_number,
            office: r.external_office,
            updatedAt: r.fmls_synced_at,
            path:
              r.source === 'fmls_bridge' && r.source_id
                ? `/v/fmls/${encodeURIComponent(r.source_id)}`
                : null,
            listedAt: r.created_at,
            status: typeof r.state === 'string' ? r.state : null,
            built: r.year_built,
            condition: Array.isArray(r.condition)
              ? r.condition.filter((c): c is string => typeof c === 'string')
              : [],
            high: typeof r.high === 'string' && r.high ? r.high : null,
            middle: typeof r.middle === 'string' && r.middle ? r.middle : null,
            oneLevel:
              Array.isArray(r.stories) &&
              r.stories.length === 1 &&
              typeof r.stories[0] === 'string' &&
              /^one$/i.test(r.stories[0]),
            hoa: hoaOf(r.hoa),
            live: liveHomeOf(r),
            of: {
              ...homeCommunityOf(r.place?.facts, r.place?.home_facts),
              county: r.place?.county ?? null,
            },
          },
        ]
      : [];
  });
}

/** What decides which homes are a list's: its buyer's brief, or its conditions. */
const listOf = (row: Pick<PickRow, 'filters' | 'brief'>) => ({
  filters: storedFilters(row.filters),
  brief: pickBriefOf(row.brief),
});

/** Each filmed community's tour by slug, as the site and the app play it. */
async function filmsBySlug(): Promise<Map<string, PickFilm>> {
  const site = await fetchSiteData();
  return new Map(
    site.tours.map((t) => [
      t.slug,
      // `?? null`: a site read kept from before the length was carried has none.
      { url: t.videoUrl, poster: t.posterUrl, seconds: t.seconds ?? null },
    ]),
  );
}

const rangeOf = (c: { priceRange?: { lo: number; hi: number } | undefined }) =>
  c.priceRange ? { lo: c.priceRange.lo, hi: c.priceRange.hi } : null;

/**
 * The communities that pass the conditions, as tiles, with the homes that answer
 * them counted: those with one for sale first, and in each the most sold, as in
 * the app's feed and Search (phase1641, phase1645). They came by their row ids.
 */
export async function previewPicks(filters: PickFilters, kind: FinderKind): Promise<PickTile[]> {
  const { communities } = await loadCatalogue({ stage: AGENT_STAGE, homes: false });
  const byId = new Map(communities.map((c) => [c.id, c]));
  const sold = (id: string) => byId.get(id)?.homeFacts?.sales ?? 0;
  const ids = findCommunities(communities, filters, kind).sort((a, b) => sold(b) - sold(a));
  const [homes, films] = await Promise.all([activeHomes(ids), filmsBySlug()]);
  const tiles = ids.flatMap((id) => {
    const c = byId.get(id);
    if (!c) return [];
    const here = homes.filter((h) => h.communityId === id);
    return [
      {
        kind: 'community' as const,
        id,
        slug: c.slug,
        name: c.name,
        place: `${c.city}, ${c.state}`,
        cover: c.heroUrl,
        ...tourFigures(c.glance),
        priceRange: rangeOf(c),
        homes: here.filter((h) => homeFitsFilters(h, filters)).length,
        homesAll: here.length,
        film: films.get(c.slug) ?? null,
        at: pointOf(c),
        duesMonthly: c.homeFacts?.duesMonthly ?? null,
      },
    ];
  });
  return [...tiles.filter((t) => t.homes > 0), ...tiles.filter((t) => t.homes === 0)];
}

/** Tiles for the communities a list holds, in its order; one no longer filmed drops out. */
async function tilesFor(
  ids: readonly string[],
  list: Parameters<typeof fitsList>[1],
  homes: PickHome[],
) {
  const [{ communities }, films] = await Promise.all([
    loadCatalogue({ stage: AGENT_STAGE, homes: false }),
    filmsBySlug(),
  ]);
  const byId = new Map(communities.map((c) => [c.id, c]));
  return ids.flatMap((id): PickTile[] => {
    const c = byId.get(id);
    if (!c) return [];
    const here = homes.filter((h) => h.communityId === id);
    return [
      {
        kind: 'community',
        id,
        slug: c.slug,
        name: c.name,
        place: `${c.city}, ${c.state}`,
        cover: c.heroUrl,
        ...tourFigures(c.glance),
        priceRange: rangeOf(c),
        homes: here.filter((h) => fitsList(h, list)).length,
        homesAll: here.length,
        film: films.get(c.slug) ?? null,
        at: pointOf(c),
        duesMonthly: c.homeFacts?.duesMonthly ?? null,
      },
    ];
  });
}

/** Filmed communities as tiles, every Active home counted — the address lookup's cards (phase977). */
export async function communityTiles(ids: readonly string[]): Promise<PickTile[]> {
  return ids.length === 0
    ? []
    : tilesFor(ids, { filters: {}, brief: null }, await activeHomes(ids));
}

/**
 * The filmed cities, as tiles (phase916): those named in the conditions, or
 * every one when no place is. A city chosen on one side of town
 * ("Suwanee|northeast") is named; a whole part of the metro names none. A city
 * without a film is not offered.
 */
export async function previewCities(filters: Pick<PickFilters, 'where'>): Promise<PickTile[]> {
  const all = await filmedCities();
  if (filters.where.length === 0) return all;
  const named = filters.where.map((key) => key.split('|')[0]);
  return all.filter((c) => named.includes(c.name));
}

export async function filmedCities(): Promise<PickTile[]> {
  const [{ cities }, site] = await Promise.all([
    loadCatalogue({ stage: AGENT_STAGE, homes: false }),
    fetchSiteData(),
  ]);
  const posterOf = new Map(site.cityTours.map((t) => [t.slug, t.posterUrl]));
  return cities
    .flatMap((u): PickTile[] =>
      u.videoUrl && u.citySlug
        ? [
            {
              kind: 'city',
              id: u.id,
              slug: u.citySlug,
              name: u.name,
              place: `${u.name}, ${u.state}`,
              cover: u.heroUrl ?? '',
              ...tourFigures(u.glance),
              priceRange: null,
              homes: 0,
              homesAll: 0,
              film: {
                url: u.videoUrl,
                poster: posterOf.get(u.citySlug) ?? u.heroUrl ?? '',
                seconds: null,
              },
              at: null,
              duesMonthly: null,
            },
          ]
        : [],
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A list's places as tiles: its cities first, then its communities, each in the agent's order. */
async function placesFor(
  cityIds: readonly string[],
  communityIds: readonly string[],
  list: Parameters<typeof fitsList>[1],
  homes: PickHome[],
): Promise<PickTile[]> {
  const [cities, communities] = await Promise.all([
    cityIds.length > 0 ? filmedCities() : Promise.resolve([]),
    tilesFor(communityIds, list, homes),
  ]);
  const byId = new Map(cities.map((c) => [c.id, c]));
  return [...cityIds.flatMap((id) => byId.get(id) ?? []), ...communities];
}

// ─── The agent's side ────────────────────────────────────────────────────────

export type PickListItem = {
  id: string;
  code: string;
  url: string;
  clientName: string;
  title: string;
  /** The language its client reads it in (phase1135). */
  lang: Lang;
  /** The name of the saved picks it was sent from; null for a list made before phase893. */
  savedName: string | null;
  savedId: string | null;
  communities: number;
  cities: number;
  liked: number;
  /** Maybes, on a buyer's own page (phase1063). */
  maybe: number;
  passed: number;
  notes: number;
  watched: number;
  openedAt: string | null;
  /** Homes in budget the client has not been sent. */
  newHomes: number;
  /** Their ids — the app tells the agent about each one once (phase893). */
  freshIds: string[];
  closed: boolean;
  /** Made but not yet shared (phase921): the agent's draft. */
  draft: boolean;
  /** The client's messages (phase1137); null until they have an account. */
  threadId: string | null;
  /**
   * Sent to another agent in the conversation this one has with them as their
   * buyer (phase1669): that agent's id. They are no client of this agent's.
   */
  withAgent: string | null;
  createdAt: string;
  /**
   * Each place of the list — its cities, then its communities — as the row's
   * strip of covers draws it: the client's heart or pass, and whether they have looked at it
   * (owner: S1 + S3 off `/demos/client-picks-v3`).
   */
  marks: PickMark[];
  /** A link for several people, and nobody's own list (phase1636): each answers on theirs. */
  shared: boolean;
  /** The link this list was made or opened from. */
  fromId: string | null;
  /** Made by somebody who opened a link, not by the agent. */
  selfMade: boolean;
  /** Its person has an account and has not said their name. */
  unnamed: boolean;
  /** When the client sent their shortlist. */
  answeredAt: string | null;
  /** The agent has not looked at that shortlist, and no conversation holds it (phase1646). */
  unseen: boolean;
  /** The people who have a list from this link, and how many of them have sent their shortlist. */
  people: { all: number; opened: number; sent: number };
};

/** A pass's reason in the page's words ("Too far"); null for none, or an answer that is not a pass. */
const passWords = (r: Pick<ReactionRow, 'verdict' | 'pass_reason'> | undefined): string | null => {
  const reason = r?.verdict === 'pass' ? PASS_REASONS.find((x) => x === r.pass_reason) : undefined;
  return reason ? PASS_REASON_WORDS[reason] : null;
};

export type PickMark = {
  id: string;
  /** A list of one place is called by it in the agent's app (phase1124). */
  name: string | null;
  cover: string | null;
  verdict: 'like' | 'pass' | null;
  /** Watched its tour, opened a home there or answered it. */
  seen: boolean;
  /**
   * The answer in full (phase1063): a maybe too. `verdict` stays the heart or
   * the pass alone — an app bundle from before reads anything else as a pass.
   */
  answer: PickVerdict | null;
};

export type PickReaction = {
  verdict: 'like' | 'pass' | null;
  note: string | null;
  watchedAt: string | null;
  openedHomes: { id: string; address: string | null }[];
  /** The answer in full, a maybe too, and why a place was passed (phase1063). */
  answer: PickVerdict | null;
  passReason: string | null;
};

export type PickDetail = PickListItem & {
  note: string | null;
  filters: Json;
  kind: string;
  /** The agent's "why I picked it" line per community id. */
  reasons: Record<string, string>;
  watchNew: boolean;
  sentAt: string;
  places: (PickTile & { reaction: PickReaction | null })[];
  /** What the list asks for, in words: "$650K – $950K", "3+ bedrooms" (phase1672). */
  criteria: string[];
  /** The new homes, cheapest first. */
  fresh: FreshHome[];
  /** Clients following by email. */
  followers: number;
  /** Each person with a list from this link, and what they said (phase1636); those named first. */
  persons: PickPerson[];
};

/** One person of a link: their own list's answers, a place at a time. */
export type PickPerson = {
  /** Their list. */
  id: string;
  /** Null until they say it. */
  name: string | null;
  url: string;
  /** Their account is connected: what is sent to them goes to the app. */
  inApp: boolean;
  selfMade: boolean;
  draft: boolean;
  openedAt: string | null;
  answeredAt: string | null;
  answers: {
    placeId: string;
    answer: PickVerdict | null;
    passReason: string | null;
    note: string | null;
  }[];
};

/** The people of a link, in the order the agent typed them and then as they came. */
async function personsOf(linkId: string): Promise<PickPerson[]> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .select(
      'id, code, client_name, unnamed, self_made, draft, opened_at, answered_at, buyer_id, created_at, agent_threads(buyer_id)',
    )
    .eq('from_id', linkId)
    .order('self_made')
    .order('unnamed')
    .order('created_at')
    .order('id')
    .limit(200);
  if (error) throw new Error(`community_picks persons: ${error.message}`);
  const rows = data ?? [];
  const reactions = await reactionsOf(rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    name: r.unnamed ? null : r.client_name,
    url: pickUrl(siteOrigin(), r.code),
    inApp: r.buyer_id !== null || Boolean(r.agent_threads?.buyer_id),
    selfMade: r.self_made,
    draft: r.draft,
    openedAt: r.opened_at,
    answeredAt: r.answered_at,
    answers: reactions
      .filter((x) => x.pick_id === r.id && (x.verdict || x.note))
      .map((x) => ({
        placeId: x.community_id,
        answer: verdictOf(x.verdict),
        passReason: passWords(x),
        note: x.note,
      })),
  }));
}

/** A stored `reasons` object, read safely. */
export function reasonsOf(value: Json): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
}

/** The names of these saved picks, by id. */
async function savedNamesOf(ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (wanted.length === 0) return new Map();
  const { data } = await createUncachedServiceClient()
    .from('agent_saved_picks')
    .select('id, name')
    .in('id', wanted);
  return new Map((data ?? []).map((r) => [r.id, r.name]));
}

/**
 * These lists' communities' and cities' covers and names, by id — the same
 * pictures the feed's cards carry (`cover_storage_path`, the city unit's hero).
 *
 * Read for the ids alone since phase944. It was the whole catalogue
 * (`loadCatalogue`, the feed's pool endpoint run in process), held five
 * minutes per instance — so the first open after that read every filmed
 * place, and the You tab's Community Picks came seconds late (owner: 「you
 * tab 第一次点击后community picks load有很大的延迟」). Cities come from
 * `fetchCityGeoUnits`, which is cached for an hour.
 */
async function facesOf(
  rows: readonly Pick<PickRow, 'city_ids' | 'community_ids'>[],
): Promise<{ covers: Map<string, string>; names: Map<string, string> }> {
  const communityIds = [...new Set(rows.flatMap((r) => r.community_ids))];
  const cityIds = new Set(rows.flatMap((r) => r.city_ids));
  const [{ data }, cities] = await Promise.all([
    communityIds.length > 0
      ? createUncachedServiceClient()
          .from('communities')
          .select('id, name, cover_storage_path')
          .in('id', communityIds)
      : Promise.resolve({
          data: [] as { id: string; name: string; cover_storage_path: string | null }[],
        }),
    cityIds.size > 0 ? fetchCityGeoUnits() : Promise.resolve([]),
  ]);
  const covers = new Map([
    ...(data ?? []).flatMap((c) =>
      c.cover_storage_path ? [[c.id, publicCoverImageUrl(c.cover_storage_path)] as const] : [],
    ),
    ...cities.flatMap((u) => (cityIds.has(u.id) && u.heroUrl ? [[u.id, u.heroUrl] as const] : [])),
  ]);
  const names = new Map([
    ...(data ?? []).map((c) => [c.id, c.name] as const),
    ...cities.flatMap((u) => (cityIds.has(u.id) ? [[u.id, u.name] as const] : [])),
  ]);
  return { covers, names };
}

/**
 * The client's answers on these lists, communities and cities alike: a
 * city's (phase916) is read as a community's, its id in `community_id` and
 * no homes opened.
 */
async function reactionsOf(pickIds: readonly string[]): Promise<ReactionRow[]> {
  if (pickIds.length === 0) return [];
  const db = createUncachedServiceClient();
  const [{ data }, { data: cities }] = await Promise.all([
    db
      .from('community_pick_reactions')
      .select('*')
      .in('pick_id', [...pickIds]),
    db
      .from('community_pick_city_reactions')
      .select('*')
      .in('pick_id', [...pickIds]),
  ]);
  return [
    ...(data ?? []),
    ...(cities ?? []).map(({ city_id, ...r }) => ({
      ...r,
      community_id: city_id,
      opened_homes: [],
    })),
  ];
}

/** A list's places' ids, cities first, as the page and the row draw them. */
/** The language its client reads it in (phase1135). */
const langOfRow = (row: Pick<PickRow, 'lang'>): Lang => (isLang(row.lang) ? row.lang : 'en');

const placeIds = (row: Pick<PickRow, 'city_ids' | 'community_ids'>) => [
  ...row.city_ids,
  ...row.community_ids,
];

/** A list with the agent of the conversation it is in. */
type ListRow = PickRow & { agent_threads: { agent_id: string } | null };
const LIST_COLUMNS = `${PICK_COLUMNS}, agent_threads(agent_id)` as const;

/** The agent a list went to, when it is in a conversation where its maker is the buyer. */
const withAgentOf = (row: Pick<ListRow, 'agent_id' | 'agent_threads'>): string | null =>
  row.agent_threads && row.agent_threads.agent_id !== row.agent_id
    ? row.agent_threads.agent_id
    : null;

function listItem(
  row: ListRow,
  reactions: readonly ReactionRow[],
  fresh: readonly PickHome[],
  faces: { covers: ReadonlyMap<string, string>; names: ReadonlyMap<string, string> },
  savedNames: ReadonlyMap<string, string>,
  under: readonly UnderRow[],
): PickListItem {
  const people = under.filter((u) => u.from_id === row.id);
  const ids = placeIds(row);
  const mine = reactions.filter((r) => r.pick_id === row.id && ids.includes(r.community_id));
  const marks = ids.map((id): PickMark => {
    const r = mine.find((x) => x.community_id === id);
    const verdict = r?.verdict === 'like' || r?.verdict === 'pass' ? r.verdict : null;
    return {
      id,
      name: faces.names.get(id) ?? null,
      cover: faces.covers.get(id) ?? null,
      verdict,
      answer: verdictOf(r?.verdict),
      // Any answer counts as seen — a maybe too (phase1063), though it is not drawn as a mark.
      seen: Boolean(r && (r.verdict || r.note || r.watched_at || r.opened_homes.length > 0)),
    };
  });
  return {
    id: row.id,
    code: row.code,
    url: pickUrl(siteOrigin(), row.code),
    clientName: row.client_name,
    title: row.title,
    lang: langOfRow(row),
    savedName: row.saved_id ? (savedNames.get(row.saved_id) ?? null) : null,
    savedId: row.saved_id,
    communities: row.community_ids.length,
    cities: row.city_ids.length,
    liked: mine.filter((r) => r.verdict === 'like').length,
    maybe: mine.filter((r) => r.verdict === 'maybe').length,
    passed: mine.filter((r) => r.verdict === 'pass').length,
    notes: mine.filter((r) => r.note).length,
    watched: mine.filter((r) => r.watched_at).length,
    openedAt: row.opened_at,
    newHomes: fresh.length,
    freshIds: fresh.map((h) => h.id),
    closed: row.closed_at !== null,
    draft: row.draft,
    threadId: row.thread_id,
    withAgent: withAgentOf(row),
    createdAt: row.created_at,
    marks,
    shared: row.shared,
    fromId: row.from_id,
    selfMade: row.self_made,
    unnamed: row.unnamed,
    answeredAt: row.answered_at,
    unseen: unseenOf(row),
    people: {
      all: people.length,
      opened: people.filter((u) => u.opened_at).length,
      sent: people.filter((u) => u.answered_at).length,
    },
  };
}

type UnderRow = Pick<PickRow, 'from_id' | 'opened_at' | 'answered_at'>;

/** Every list made or opened from these links. */
async function underOf(ids: readonly string[]): Promise<UnderRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .select('from_id, opened_at, answered_at')
    .in('from_id', [...ids])
    .limit(1000);
  if (error) throw new Error(`community_picks under: ${error.message}`);
  return data ?? [];
}

/** Somebody the agent can be told of: who has said their name, or has an account. */
const KNOWN = 'unnamed.eq.false,thread_id.not.is.null';

/** The new homes of a list: in budget, in its communities, neither sent nor passed over. */
export function freshHomes(
  row: Pick<PickRow, 'filters' | 'brief' | 'community_ids' | 'homes_sent' | 'homes_skipped'>,
  homes: readonly PickHome[],
): PickHome[] {
  const list = listOf(row);
  const budget = homes.filter(
    (h) => row.community_ids.includes(h.communityId) && fitsList(h, list),
  );
  const ids = new Set(
    newHomes(
      budget.map((h) => h.id),
      row.homes_sent,
      row.homes_skipped,
    ),
  );
  return budget.filter((h) => ids.has(h.id));
}

/**
 * An agent's lists, newest first; `ids` for some of them (one client's,
 * phase1137). Somebody who opened a link and has not said who they are is
 * counted on that link and has no row here.
 */
export async function listPicks(agentId: string, ids?: readonly string[]): Promise<PickListItem[]> {
  if (ids?.length === 0) return [];
  const own = createUncachedServiceClient()
    .from('community_picks')
    .select(LIST_COLUMNS)
    .eq('agent_id', agentId)
    .or(KNOWN);
  const { data, error } = await (ids ? own.in('id', [...ids]) : own)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(`community_picks: ${error.message}`);
  const rows = (data ?? []) as ListRow[];
  const [reactions, homes, faces, savedNames, under] = await Promise.all([
    reactionsOf(rows.map((r) => r.id)),
    activeHomes([...new Set(rows.filter((r) => !r.closed_at).flatMap((r) => r.community_ids))]),
    facesOf(rows),
    savedNamesOf(rows.map((r) => r.saved_id)),
    underOf(rows.filter((r) => !r.self_made).map((r) => r.id)),
  ]);
  return rows.map((r) =>
    // Only the lists the agent made are told of new homes: one person, one telling.
    listItem(r, reactions, hasNews(r) ? freshHomes(r, homes) : [], faces, savedNames, under),
  );
}

/** A list new homes are looked for on: open, and made by the agent for one person. */
const hasNews = (r: Pick<PickRow, 'closed_at' | 'shared' | 'self_made'>) =>
  !r.closed_at && !r.shared && !r.self_made;

/** What an agent's letter to this list's person is kept under. */
const keyOf = (r: Pick<PickRow, 'id' | 'client_name' | 'self_made'>) =>
  clientKey({ id: r.id, clientName: r.client_name, selfMade: r.self_made });

/**
 * A shortlist the agent has not looked at, where there is no conversation for
 * it to wait in (phase1646): from somebody with no account.
 */
const unseenOf = (r: Pick<PickRow, 'thread_id' | 'answered_at' | 'answers_seen_at'>): boolean =>
  r.thread_id === null &&
  r.answered_at !== null &&
  Date.parse(r.answered_at) > Date.parse(r.answers_seen_at);

/** The agent is looking at what these lists' client answered. */
export async function seeAnswers(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    .update({ answers_seen_at: new Date().toISOString() })
    .in('id', [...ids]);
  if (error) throw new Error(`community_picks seen: ${error.message}`);
}

/** Whose each of an agent's lists is, newest first: what `clientGroups` goes by (phase1137). */
export async function listNames(agentId: string): Promise<ListName[]> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .select(
      'id, agent_id, client_name, thread_id, unnamed, self_made, answered_at, answers_seen_at, agent_threads(agent_id)',
    )
    .eq('agent_id', agentId)
    .eq('shared', false)
    .or(KNOWN)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(`community_picks: ${error.message}`);
  // One sent to an agent this one writes to is no client's (phase1669).
  const clients = (data ?? []).filter((r) => !withAgentOf(r));
  return clients.map((r) => ({
    id: r.id,
    clientName: r.client_name,
    threadId: r.thread_id,
    ...(r.unnamed ? { unnamed: true } : {}),
    ...(r.self_made ? { selfMade: true } : {}),
    unseen: unseenOf(r),
  }));
}

/** Lists as a thread shows them (phase1137): their places and the client's answers. */
export async function threadLists(
  by: { ids: string[] } | { threadId: string },
): Promise<ThreadList[]> {
  if ('ids' in by && by.ids.length === 0) return [];
  const all = createUncachedServiceClient().from('community_picks').select(LIST_COLUMNS);
  const { data, error } = await ('ids' in by
    ? all.in('id', by.ids)
    : all.eq('thread_id', by.threadId)
  ).limit(200);
  if (error) throw new Error(`community_picks: ${error.message}`);
  const rows = (data ?? []) as ListRow[];
  const [reactions, faces] = await Promise.all([reactionsOf(rows.map((r) => r.id)), facesOf(rows)]);
  return rows.map((row) => {
    const places = placeIds(row);
    return {
      id: row.id,
      from: withAgentOf(row) ? ('buyer' as const) : ('agent' as const),
      code: row.code,
      title: row.title,
      communities: row.community_ids.length,
      cities: row.city_ids.length,
      draft: row.draft,
      closed: row.closed_at !== null,
      openedAt: row.opened_at,
      createdAt: row.created_at,
      places: places.map((id) => ({
        id,
        name: faces.names.get(id) ?? null,
        cover: faces.covers.get(id) ?? null,
      })),
      answers: reactions
        .filter((r) => r.pick_id === row.id && places.includes(r.community_id))
        .map((r) => ({
          placeId: r.community_id,
          answer: verdictOf(r.verdict),
          reason: passWords(r),
          note: r.note,
          at: r.updated_at,
        })),
    };
  });
}

async function ownRow(agentId: string, id: string): Promise<ListRow | null> {
  const { data } = await createUncachedServiceClient()
    .from('community_picks')
    .select(LIST_COLUMNS)
    .eq('id', id)
    .eq('agent_id', agentId)
    .maybeSingle();
  return (data as ListRow | null) ?? null;
}

/** A new home as the page that sends it shows it (phase1672). */
export type FreshHome = PickHome & {
  /** Its photographs in the listing's order, when it is the only new one; else none. */
  photos: string[];
  photoCount: number;
};

/** The listing's photographs of these homes, by id. */
async function photosOf(ids: readonly string[]): Promise<Map<string, string[]>> {
  if (ids.length === 0) return new Map();
  const db = createUncachedServiceClient();
  const rows = await readByIds(ids, (batch, from, to) =>
    db.from('listings').select('id, remote_photos').in('id', batch).order('id').range(from, to),
  );
  return new Map(rows.map((r) => [r.id, remotePhotosOf(r.remote_photos).map((p) => p.url)]));
}

export async function pickDetail(agentId: string, id: string): Promise<PickDetail | null> {
  const row = await ownRow(agentId, id);
  if (!row) return null;
  const db = createUncachedServiceClient();
  const [persons, reactions, homes, follows] = await Promise.all([
    personsOf(row.id),
    reactionsOf([row.id]),
    activeHomes(row.community_ids),
    db
      .from('community_pick_follows')
      .select('id', { count: 'exact', head: true })
      .eq('pick_id', row.id)
      .is('stopped_at', null),
  ]);
  const tiles = await placesFor(row.city_ids, row.community_ids, listOf(row), homes);
  const addressOf = new Map(homes.map((h) => [h.id, h.address]));
  const fresh = hasNews(row) ? freshHomes(row, homes) : [];
  const faces = {
    covers: new Map(tiles.map((t) => [t.id, t.cover])),
    names: new Map(tiles.map((t) => [t.id, t.name])),
  };
  const [savedNames, photos] = await Promise.all([
    savedNamesOf([row.saved_id]),
    photosOf(fresh.map((h) => h.id)),
  ]);
  const list = listOf(row);
  return {
    ...listItem(
      row,
      reactions,
      fresh,
      faces,
      savedNames,
      persons.map((p) => ({ from_id: row.id, opened_at: p.openedAt, answered_at: p.answeredAt })),
    ),
    note: row.note,
    filters: row.filters,
    kind: row.kind,
    reasons: reasonsOf(row.reasons),
    watchNew: row.watch_new,
    sentAt: row.sent_at,
    places: tiles.map((t) => {
      const r = reactions.find((x) => x.community_id === t.id);
      return {
        ...t,
        reaction: r
          ? {
              verdict: r.verdict === 'like' || r.verdict === 'pass' ? r.verdict : null,
              answer: verdictOf(r.verdict),
              passReason: passWords(r),
              note: r.note,
              watchedAt: r.watched_at,
              openedHomes: r.opened_homes.map((h) => ({
                id: h,
                address: addressOf.get(h) ?? null,
              })),
            }
          : null,
      };
    }),
    criteria: list.brief ? briefWords(list.brief) : criteriaWords(list.filters),
    fresh: fresh.map((h) => {
      const all = photos.get(h.id) ?? [];
      return {
        ...h,
        // Every one of them where the page has one home to show.
        photos: fresh.length === 1 ? all : [],
        photoCount: all.length,
      };
    }),
    followers: follows.count ?? 0,
    persons,
  };
}

// ─── Saved picks (phase893) ──────────────────────────────────────────────────

export type SavedPicks = {
  id: string;
  name: string;
  filters: Json;
  kind: string;
  communityIds: string[];
  cityIds: string[];
  reasons: Record<string, string>;
  /** Clients it has gone to. */
  sentTo: number;
  updatedAt: string;
};

type SavedRow = Database['public']['Tables']['agent_saved_picks']['Row'];

/** The agent's saved picks, most recently used first. */
export async function listSaved(agentId: string): Promise<SavedPicks[]> {
  const db = createUncachedServiceClient();
  const { data, error } = await db
    .from('agent_saved_picks')
    .select('*')
    .eq('agent_id', agentId)
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`agent_saved_picks: ${error.message}`);
  const rows = data ?? [];
  const { data: sent } = rows.length
    ? await db
        .from('community_picks')
        .select('saved_id')
        .eq('agent_id', agentId)
        .in(
          'saved_id',
          rows.map((r) => r.id),
        )
    : { data: [] };
  return rows.map((r: SavedRow) => ({
    id: r.id,
    name: r.name,
    filters: r.filters,
    kind: r.kind,
    communityIds: r.community_ids,
    cityIds: r.city_ids,
    reasons: reasonsOf(r.reasons),
    sentTo: (sent ?? []).filter((s) => s.saved_id === r.id).length,
    updatedAt: r.updated_at,
  }));
}

export type PicksToSend = {
  saved: {
    /** Saved picks this starts from — updated with what the agent changed. */
    id?: string | undefined;
    name: string;
    filters: PickFilters;
    kind: FinderKind;
    communityIds: string[];
    cityIds: string[];
    reasons: Record<string, string>;
  };
  clients: {
    name: string;
    title?: string | undefined;
    note?: string | undefined;
    lang: Lang;
    /**
     * The client's messages with this agent, when the list is made from there
     * (phase1137); or this agent's own with another agent (phase1669).
     */
    threadId?: string | undefined;
  }[];
  watchNew: boolean;
  /** Made at Create picks, shared after (phase921): a draft until `shared`. */
  draft?: boolean | undefined;
  /**
   * One link for all of them (phase1636): each opener taps their name and has
   * their own list. With no clients it is for anyone who opens it.
   */
  link?:
    | {
        /** A link made before, which these clients are added to. */
        id?: string | undefined;
        title?: string | undefined;
        note?: string | undefined;
        lang: Lang;
      }
    | undefined;
};

/**
 * New picks for one or more clients (phase893): the saved picks are kept (or
 * updated), then each client gets their own list and link, so what each one
 * likes is theirs. The homes in budget there now count as sent — the client
 * sees them on the page — so only homes listed afterwards are new.
 */
export async function sendPicks(
  agent: Pick<AgentRow, 'id' | 'name'>,
  /** The agent's own account. */
  userId: string,
  input: PicksToSend,
): Promise<{ saved: SavedPicks; picks: PickDetail[]; link?: PickDetail }> {
  const db = createUncachedServiceClient();
  const ids = [...new Set(input.saved.communityIds)];
  const cityIds = [...new Set(input.saved.cityIds)];
  // Reasons only for places in the list, trimmed, empty ones dropped.
  const reasons = Object.fromEntries(
    Object.entries(input.saved.reasons)
      .map(([k, v]) => [k, v.trim()] as const)
      .filter(([k, v]) => (ids.includes(k) || cityIds.includes(k)) && v.length > 0),
  );
  const savedFields = {
    name: input.saved.name,
    filters: input.saved.filters as unknown as Json,
    kind: input.saved.kind,
    community_ids: ids,
    city_ids: cityIds,
    reasons,
    updated_at: new Date().toISOString(),
  };
  let savedId: string | null = null;
  if (input.saved.id) {
    const { data } = await db
      .from('agent_saved_picks')
      .update(savedFields)
      .eq('id', input.saved.id)
      .eq('agent_id', agent.id)
      .select('id')
      .maybeSingle();
    savedId = data?.id ?? null;
  }
  if (!savedId) {
    const { data, error } = await db
      .from('agent_saved_picks')
      .insert({ ...savedFields, agent_id: agent.id })
      .select('id')
      .single();
    if (error || !data) throw new Error(`agent_saved_picks insert: ${error?.message}`);
    savedId = data.id;
  }

  const homes = await activeHomes(ids);
  const sent = homes.filter((h) => homeFitsFilters(h, input.saved.filters)).map((h) => h.id);
  const threads = await openThreads(
    agent.id,
    userId,
    input.clients.flatMap((c) => c.threadId ?? []),
  );
  const same = {
    agent_id: agent.id,
    filters: input.saved.filters as unknown as Json,
    kind: input.saved.kind,
    community_ids: ids,
    city_ids: cityIds,
    draft: input.draft ?? false,
    homes_sent: sent,
    saved_id: savedId,
    reasons,
  };
  const before = input.link?.id ? await ownRow(agent.id, input.link.id) : null;
  const linkId = before?.shared
    ? before.id
    : input.link
      ? await insertPick({
          ...same,
          shared: true,
          watch_new: false,
          client_name:
            input.clients.length > 0 ? namesWords(input.clients.map((c) => c.name)) : ANYONE,
          title: input.link.title || linkTitle(ids.length, cityIds.length),
          note: input.link.note ?? letterNote(null, agent.name),
          lang: input.link.lang,
        })
      : null;
  const picks: PickDetail[] = [];
  for (const client of input.clients) {
    const thread = client.threadId ? threads.get(client.threadId) : undefined;
    const id = await insertPick({
      ...same,
      from_id: linkId,
      client_name: client.name,
      title: client.title || letterTitle(client.name, ids.length, cityIds.length),
      note: client.note ?? letterNote(client.name, agent.name),
      watch_new: input.watchNew,
      lang: client.lang,
      thread_id: thread?.id ?? null,
      // Else it would be its conversation's buyer's: the agent who sends it.
      ...(thread?.toAgent ? { buyer_id: thread.toAgent } : {}),
    });
    const detail = await pickDetail(agent.id, id);
    if (!detail) throw new Error('community_picks: the new row was not read back');
    picks.push(detail);
  }
  if (before?.shared && linkId) await nameLink(linkId);
  const saved = (await listSaved(agent.id)).find((s) => s.id === savedId);
  if (!saved) throw new Error('agent_saved_picks: the saved row was not read back');
  const link = linkId ? await pickDetail(agent.id, linkId) : null;
  return { saved, picks, ...(link ? { link } : {}) };
}

/** A link for several is called by the clients on it. */
async function nameLink(linkId: string): Promise<void> {
  const db = createUncachedServiceClient();
  const { data, error } = await db
    .from('community_picks')
    .select('client_name')
    .eq('from_id', linkId)
    .eq('self_made', false)
    .order('created_at')
    .order('id');
  if (error) throw new Error(`community_picks names: ${error.message}`);
  const name = namesWords((data ?? []).map((r) => r.client_name)) || ANYONE;
  const { error: nameError } = await db
    .from('community_picks')
    .update({ client_name: name })
    .eq('id', linkId);
  if (nameError) throw new Error(`community_picks name: ${nameError.message}`);
}

/**
 * Those of these conversations a list of this agent's can go in, with nobody
 * blocked in them: with a client of theirs, or the one they have with another
 * agent as that one's buyer (phase1669; owner, 2027-01-01:
 * 「message里选择communities应默认走community picks的流程」). `toAgent`: that
 * agent's account, whose the list is.
 */
async function openThreads(
  agentId: string,
  userId: string,
  ids: readonly string[],
): Promise<Map<string, { id: string; toAgent: string | null }>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await createUncachedServiceClient()
    .from('agent_threads')
    .select('id, agent_id, buyer_id, agents(user_id)')
    .is('buyer_blocked_at', null)
    .is('agent_blocked_at', null)
    .in('id', [...ids]);
  if (error) throw new Error(`agent_threads: ${error.message}`);
  return new Map(
    (data ?? []).flatMap((t): [string, { id: string; toAgent: string | null }][] => {
      if (t.agent_id === agentId) return [[t.id, { id: t.id, toAgent: null }]];
      const toAgent = t.agents?.user_id;
      return toAgent && t.buyer_id === userId ? [[t.id, { id: t.id, toAgent }]] : [];
    }),
  );
}

/** Messages are off in this conversation, by either side. */
async function isBlocked(threadId: string): Promise<boolean> {
  const { data, error } = await createUncachedServiceClient()
    .from('agent_threads')
    .select('buyer_blocked_at, agent_blocked_at')
    .eq('id', threadId)
    .maybeSingle();
  if (error) throw new Error(`agent_threads: ${error.message}`);
  return Boolean(data?.buyer_blocked_at || data?.agent_blocked_at);
}

export type SavedDetail = SavedPicks & {
  /** Its cities and communities as tiles, homes counted in its budget; one no longer filmed drops out. */
  places: PickTile[];
  /** The lists sent from it, newest first. */
  lists: PickListItem[];
};

/** One of the agent's saved picks, with its communities and the lists sent from it (phase902). */
export async function savedDetail(agentId: string, id: string): Promise<SavedDetail | null> {
  const saved = (await listSaved(agentId)).find((s) => s.id === id);
  if (!saved) return null;
  const homes = await activeHomes(saved.communityIds);
  const [places, lists] = await Promise.all([
    placesFor(
      saved.cityIds,
      saved.communityIds,
      { filters: storedFilters(saved.filters), brief: null },
      homes,
    ),
    listPicks(agentId),
  ]);
  return { ...saved, places, lists: lists.filter((l) => l.savedId === id) };
}

/** Rename saved picks, change their communities or their reasons (phase902). */
export async function patchSaved(
  agentId: string,
  id: string,
  patch: {
    name?: string | undefined;
    communityIds?: string[] | undefined;
    cityIds?: string[] | undefined;
    reasons?: Record<string, string> | undefined;
  },
): Promise<SavedDetail | null> {
  const update: Database['public']['Tables']['agent_saved_picks']['Update'] = {
    updated_at: new Date().toISOString(),
  };
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.communityIds !== undefined) update.community_ids = [...new Set(patch.communityIds)];
  if (patch.cityIds !== undefined) update.city_ids = [...new Set(patch.cityIds)];
  if (patch.reasons !== undefined) {
    update.reasons = Object.fromEntries(
      Object.entries(patch.reasons)
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v.length > 0),
    );
  }
  const { data, error } = await createUncachedServiceClient()
    .from('agent_saved_picks')
    .update(update)
    .eq('id', id)
    .eq('agent_id', agentId)
    .select('id');
  if (error) throw new Error(`agent_saved_picks update: ${error.message}`);
  if ((data ?? []).length === 0) return null;
  return savedDetail(agentId, id);
}

/** Saved picks the agent no longer wants; lists already sent keep working. */
export async function deleteSaved(agentId: string, id: string): Promise<boolean> {
  const { data, error } = await createUncachedServiceClient()
    .from('agent_saved_picks')
    .delete()
    .eq('id', id)
    .eq('agent_id', agentId)
    .select('id');
  if (error) throw new Error(`agent_saved_picks delete: ${error.message}`);
  return (data ?? []).length > 0;
}

export type PickPatch = {
  clientName?: string | undefined;
  title?: string | undefined;
  note?: string | null | undefined;
  communityIds?: string[] | undefined;
  cityIds?: string[] | undefined;
  watchNew?: boolean | undefined;
  closed?: boolean | undefined;
  /** It went out through the share sheet: no longer a draft (phase921). */
  shared?: true | undefined;
  /** Sent in the app (phase1137): the client is told, once. */
  notify?: true | undefined;
  reasons?: Record<string, string> | undefined;
  lang?: Lang | undefined;
};

export async function patchPick(
  agentId: string,
  id: string,
  patch: PickPatch,
): Promise<PickDetail | null> {
  const row = await ownRow(agentId, id);
  if (!row) return null;
  const update: Database['public']['Tables']['community_picks']['Update'] = {
    updated_at: new Date().toISOString(),
  };
  if (patch.clientName !== undefined) update.client_name = patch.clientName;
  if (patch.title !== undefined) update.title = patch.title;
  if (patch.note !== undefined) update.note = patch.note || null;
  if (patch.watchNew !== undefined) update.watch_new = patch.watchNew;
  if (patch.closed !== undefined) update.closed_at = patch.closed ? new Date().toISOString() : null;
  if (patch.shared) update.draft = false;
  if (patch.lang !== undefined) update.lang = patch.lang;
  if (patch.reasons !== undefined) {
    update.reasons = Object.fromEntries(
      Object.entries(patch.reasons)
        .map(([k, v]) => [k, v.trim()] as const)
        .filter(([, v]) => v.length > 0),
    );
  }
  if (patch.communityIds !== undefined) {
    // A buyer's page keeps a community that is waiting for its film
    // (phase1063): the app shows — and so sends back — only the filmed ones,
    // and its save must not be what takes the others off the list.
    const waiting = row.brief
      ? await (async () => {
          const shown = new Set(
            (await tilesFor(row.community_ids, listOf(row), [])).map((t) => t.id),
          );
          return row.community_ids.filter((c) => !shown.has(c));
        })()
      : [];
    const ids = [...new Set([...patch.communityIds, ...waiting])];
    // A community added later comes with the homes in budget it has now, as
    // a new list would; only homes listed after that are new.
    const added = ids.filter((c) => !row.community_ids.includes(c));
    if (added.length > 0) {
      const list = listOf(row);
      const there = (await activeHomes(added)).filter((h) => fitsList(h, list));
      update.homes_sent = withAdded(
        row.homes_sent,
        there.map((h) => h.id),
      );
    }
    update.community_ids = ids;
  }
  if (patch.cityIds !== undefined) update.city_ids = [...new Set(patch.cityIds)];
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    .update(update)
    .eq('id', id)
    .eq('agent_id', agentId);
  if (error) throw new Error(`community_picks update: ${error.message}`);
  await patchUnder(row, update);
  if (patch.shared && patch.notify && row.draft && row.thread_id) {
    tellOfPicks({
      agentId,
      threadId: row.thread_id,
      pickId: id,
      code: row.code,
      title: update.title ?? row.title,
      homes: 0,
    });
  }
  return pickDetail(agentId, id);
}

/**
 * What changes on a link changes for everybody who has a list from it: its
 * places, the agent's reasons, and whether it is open. A link that has gone
 * out has reached each of its people who are not in the app; those who are get
 * theirs there, each told once.
 */
async function patchUnder(
  link: PickRow,
  update: Database['public']['Tables']['community_picks']['Update'],
): Promise<void> {
  const db = createUncachedServiceClient();
  const { community_ids, city_ids, reasons, closed_at, homes_sent } = update;
  const same: typeof update = {
    ...(community_ids ? { community_ids } : {}),
    ...(city_ids ? { city_ids } : {}),
    ...(reasons !== undefined ? { reasons } : {}),
    ...(closed_at !== undefined ? { closed_at } : {}),
  };
  if (Object.keys(same).length > 0) {
    const { error } = await db.from('community_picks').update(same).eq('from_id', link.id);
    if (error) throw new Error(`community_picks under update: ${error.message}`);
  }
  // The homes of an added community count as sent, beside what each has been sent apart.
  const added = (homes_sent ?? []).filter((h) => !link.homes_sent.includes(h));
  if (added.length > 0) {
    const { data } = await db
      .from('community_picks')
      .select('id, homes_sent')
      .eq('from_id', link.id)
      .eq('self_made', false);
    for (const l of data ?? []) {
      const { error } = await db
        .from('community_picks')
        .update({ homes_sent: withAdded(l.homes_sent, added) })
        .eq('id', l.id);
      if (error) throw new Error(`community_picks under homes: ${error.message}`);
    }
  }
  if (link.shared && update.draft === false) {
    const { error } = await db
      .from('community_picks')
      .update({ draft: false })
      .eq('from_id', link.id)
      .is('thread_id', null);
    if (error) throw new Error(`community_picks under sent: ${error.message}`);
  }
}

/** Deletes a list; a link for several goes with the lists made and opened from it. */
export async function deletePick(agentId: string, id: string): Promise<boolean> {
  const row = await ownRow(agentId, id);
  if (!row) return false;
  if (row.shared) {
    const { error } = await createUncachedServiceClient()
      .from('community_picks')
      .delete()
      .eq('from_id', id)
      .eq('agent_id', agentId);
    if (error) throw new Error(`community_picks under delete: ${error.message}`);
  }
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .delete()
    .eq('id', id)
    .eq('agent_id', agentId)
    .select('id');
  if (error) throw new Error(`community_picks delete: ${error.message}`);
  return (data ?? []).length > 0;
}

/**
 * The agent sent some new homes (by the share sheet, with the list's link, or
 * in the app: `notify`) and passed over the rest: the sent ones are NEW on the
 * client's page until the next batch.
 */
export async function sendHomes(
  agentId: string,
  id: string,
  sent: readonly string[],
  skipped: readonly string[],
  notify = false,
): Promise<PickDetail | null> {
  const row = await ownRow(agentId, id);
  if (!row) return null;
  const update: Database['public']['Tables']['community_picks']['Update'] = {
    homes_skipped: withAdded(row.homes_skipped, skipped),
    updated_at: new Date().toISOString(),
  };
  // Only when some are: passing over, which the app does as its page opens
  // (phase1671), must not write back what was sent before a send it overlaps.
  if (sent.length > 0) {
    update.homes_sent = withAdded(row.homes_sent, sent);
    update.homes_new = [...sent];
    update.sent_at = new Date().toISOString();
  }
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    .update(update)
    .eq('id', id)
    .eq('agent_id', agentId);
  if (error) throw new Error(`community_picks send: ${error.message}`);
  const homes = sent.filter((h) => !row.homes_sent.includes(h)).length;
  if (notify && homes > 0 && row.thread_id) {
    tellOfPicks({
      agentId,
      threadId: row.thread_id,
      pickId: id,
      code: row.code,
      title: row.title,
      homes,
    });
  }
  return pickDetail(agentId, id);
}

/**
 * These homes are not new in these lists any more: the agent has looked at
 * them for the same client in another list of theirs (phase1671). Two lists
 * of the same communities offered each home twice.
 */
export async function passOver(
  agentId: string,
  ids: readonly string[],
  homes: readonly string[],
): Promise<void> {
  if (ids.length === 0 || homes.length === 0) return;
  const db = createUncachedServiceClient();
  const { data, error } = await db
    .from('community_picks')
    .select('id, homes_skipped')
    .eq('agent_id', agentId)
    .in('id', [...ids]);
  if (error) throw new Error(`community_picks pass over: ${error.message}`);
  await Promise.all(
    (data ?? []).map(async (row) => {
      const { error: failed } = await db
        .from('community_picks')
        .update({ homes_skipped: withAdded(row.homes_skipped, homes) })
        .eq('id', row.id)
        .eq('agent_id', agentId);
      if (failed) throw new Error(`community_picks pass over: ${failed.message}`);
    }),
  );
}

// ─── The client's page ───────────────────────────────────────────────────────

export type PickPageHome = PickHome & {
  isNew: boolean;
  /** New or redone, on a list with a brief (phase1063); null otherwise. */
  fresh: 'new' | 'redone' | null;
  /** What the brief prefers, as this home's listing has it: "One level", "No HOA". */
  tags: string[];
};

export type PickVerdict = 'like' | 'maybe' | 'pass';

export type PickPagePlace = PickTile & {
  /** The agent's line on why they picked it; null when they wrote none. */
  reason: string | null;
  film: PickFilm | null;
  /** Why it is on a buyer's page, from the feed's count (phase1063); empty on a list without a brief. */
  basis: string[];
  /** In budget — or fitting the list's brief — cheapest first; NEW ones first. */
  homesInBudget: PickPageHome[];
  reaction: { verdict: PickVerdict | null; note: string | null; passReason: string | null };
};

export type PickPage =
  | { closed: true; agentName: string; lang: Lang }
  | {
      closed: false;
      code: string;
      /** Who is reading, and what the page has to ask them (phase1636). */
      who: PickWho;
      /** What its client reads it in; its own words are English here (`./say.ts`). */
      lang: Lang;
      clientName: string;
      title: string;
      note: string | null;
      criteria: string[];
      /** The limits of the cities a buyer's page holds, for its map (phase1063.13); empty otherwise. */
      cityLimits: { name: string; ring: { lat: number; lng: number }[] }[];
      /** Blocks of facts above the communities, written for this buyer; empty on every other list. */
      blocks: BriefBlock[];
      /** The place the buyer wants to stay near, for the map of the picks; null when the brief names none. */
      anchor: { name: string; lat: number; lng: number } | null;
      /** What the homes under each community are: in the budget, or fitting the buyer's brief (phase1063). */
      homesAre: 'budget' | 'brief';
      /** The homes answer more than a price (phase1127): "that fit", not "in your budget". */
      homesFit: boolean;
      /** Nothing was asked of a home: "for sale", with no budget named (phase1645). */
      homesAny: boolean;
      /**
       * The client's answers as they stand have been sent to the agent: false
       * before the first send, and again once an answer changes after it.
       */
      answersSent: boolean;
      /** They were sent once, so what is unsent now is a change. */
      answersSentBefore: boolean;
      agent: ReturnType<typeof agentCard> & {
        /** The agent has an account, so a message in the app reaches them (phase1137). */
        messages: boolean;
      };
      /**
       * The agent wrote to this client while they had no account (phase1173),
       * and they have not opened it: the web page says so, and where the app is;
       * the app opens it (`openWaitingFor`).
       */
      messageWaiting: boolean;
      places: PickPagePlace[];
      /** What the others on this link said, each under their name (`everyoneOn`). */
      others: PersonSaid[];
      /** The reader's list is an account's already (phase1643): the web page does not offer one. */
      kept: boolean;
      /** Percho's mark over the films (phase932) — off when the agent has paid it away. */
      mark: boolean;
    };

/**
 * Who a page is read by (phase1636). `mine`: their own list is open. `free`:
 * nobody has answered here yet, and the list is theirs who does. `new`: they
 * get their own at their first answer. `ask`: they say who they are first,
 * by one of `names` or by typing another.
 */
export type PickWho = {
  is: 'mine' | 'free' | 'new' | 'ask';
  /** What the agent knows them by; null until they say it. */
  name: string | null;
  names: NameToClaim[];
};

/** The page of a link as this person sees it: their own list's letter, places and answers. */
export async function pickPage(code: string, visitor: Visitor = {}): Promise<PickPage | null> {
  const link = await pickByCode(code);
  if (!link) return null;
  const db = createUncachedServiceClient();
  const [{ data: agentRow }, { at, names }, everyone] = await Promise.all([
    db
      .from('agents')
      .select(
        'id,user_id,slug,name,brokerage,phone,email,license_no,headshot_url,voice_id,super_admin,watermark_off',
      )
      .eq('id', link.agent_id)
      .maybeSingle(),
    standingAt(link, visitor),
    link.closed_at ? [] : everyoneOn(link),
  ]);
  if (!agentRow) return null;
  if (link.closed_at) {
    return { closed: true, agentName: agentRow.name, lang: langOfRow(link) };
  }
  const own = at.kind === 'mine' || at.kind === 'free' ? at.list : null;
  const row = own ?? link;

  const list = listOf(row);
  const { brief } = list;
  const [homes, reactions, site, spotlights] = await Promise.all([
    activeHomes(row.community_ids),
    own ? reactionsOf([own.id]) : [],
    fetchSiteData(),
    agentSpotlights(row.agent_id, row.community_ids),
  ]);
  const tiles = await placesFor(row.city_ids, row.community_ids, list, homes);
  const reasons = reasonsOf(row.reasons);
  const tourBySlug = new Map(site.tours.map((t) => [t.slug, t]));
  const fresh = new Set(row.homes_new);
  const places = tiles.flatMap((t): PickPagePlace[] => {
    // The agent's own Spotlight of it, else the film the app plays; a city's is its own.
    const own = spotlights.get(t.id);
    const tour = tourBySlug.get(t.slug);
    const film =
      t.kind === 'city'
        ? t.film
        : own
          ? { url: streamManifestUrl(own), poster: streamPosterUrl(own), seconds: null }
          : tour
            ? { url: tour.videoUrl, poster: tour.posterUrl, seconds: tour.seconds ?? null }
            : null;
    const r = reactions.find((x) => x.community_id === t.id);
    const inBudgetHomes = homes
      .filter((h) => h.communityId === t.id && fitsList(h, list))
      .map((h) => ({
        ...h,
        isNew: fresh.has(h.id),
        fresh: brief ? homeFreshness(h, brief) : null,
        tags: brief ? homeTags(h, brief) : [],
      }))
      .sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return [
      {
        ...t,
        film,
        reason: reasons[t.id] ?? null,
        basis: basisWords(brief?.facts[t.id], brief?.anchor?.name, {
          oneLevel: brief?.oneLevel ?? false,
          noHoa: brief?.noHoa ?? false,
          duesMonthly: t.duesMonthly,
        }),
        homesInBudget: inBudgetHomes,
        reaction: {
          verdict: verdictOf(r?.verdict),
          note: r?.note ?? null,
          passReason: r?.verdict === 'pass' ? (r.pass_reason ?? null) : null,
        },
      },
    ];
  });
  // A buyer who asked where the cities are gets their limits on the map of the picks.
  const citySlugs = brief ? tiles.filter((t) => t.kind === 'city').map((t) => t.slug) : [];
  const { data: cityRows } =
    citySlugs.length > 0
      ? await db.from('cities').select('slug, name, boundary').in('slug', citySlugs)
      : { data: [] };
  const cityLimits = (cityRows ?? []).flatMap((c) => {
    const ring = limitsRing(c.boundary, 120);
    return ring ? [{ name: c.name, ring }] : [];
  });
  return {
    closed: false,
    // The link they came by, whosever list it shows: everything they do goes by it.
    code: link.code,
    who: { is: at.kind, name: own && !own.unnamed ? own.client_name : null, names },
    lang: langOfRow(row),
    clientName: row.client_name,
    title: row.title,
    note: row.note,
    criteria: brief ? briefWords(brief) : criteriaWords(list.filters),
    homesAre: brief ? 'brief' : 'budget',
    homesFit: brief !== null || asksMoreThanPrice(list.filters),
    homesAny: brief === null && asksNothing(list.filters),
    blocks: brief?.blocks ?? [],
    cityLimits,
    anchor: brief?.anchor
      ? { name: brief.anchor.name, lat: brief.anchor.lat, lng: brief.anchor.lng }
      : null,
    answersSentBefore: own?.answered_at != null,
    answersSent:
      own != null &&
      row.answered_at !== null &&
      !reactions.some(
        (r) =>
          (r.verdict || r.note) && Date.parse(r.updated_at) > Date.parse(row.answered_at ?? ''),
      ),
    agent: { ...agentCard(agentRow as AgentRow), messages: agentRow.user_id !== null },
    messageWaiting: own !== null && !own.unnamed && (await hasWaiting(own.agent_id, keyOf(own))),
    places,
    others: othersOf(everyone, at),
    kept: own !== null && own.holder !== null,
    mark: !agentRow.watermark_off,
  };
}

/** All of them but the reader, and no list's id. */
const othersOf = (everyone: readonly OnLink[], at: Standing<HeldRow>): PersonSaid[] =>
  everyone
    .filter((p) => !('list' in at) || p.id !== at.list.id)
    .map(({ name, answers }) => ({ name, answers }));

/** What the others have said by now, for a page that is open already; null when the link is not. */
export async function othersAt(code: string, visitor: Visitor): Promise<PersonSaid[] | null> {
  const link = await openByCode(code);
  if (!link) return null;
  const [{ at }, everyone] = await Promise.all([standingAt(link, visitor), everyoneOn(link)]);
  return othersOf(everyone, at);
}

/** The stream uid of the agent's live Spotlight of each of these communities. */
async function agentSpotlights(
  agentId: string,
  communityIds: readonly string[],
): Promise<Map<string, string>> {
  const db = createUncachedServiceClient();
  const { data: films } = await db
    .from('agent_films')
    .select('community_id, assembly_id')
    .eq('agent_id', agentId)
    .in('community_id', [...communityIds])
    .eq('status', 'live')
    .eq('active', true);
  const withCut = (films ?? []).filter((f) => f.assembly_id);
  if (withCut.length === 0) return new Map();
  const { data: cuts } = await db
    .from('tour_assemblies')
    .select('id, cf_stream_uid')
    .in(
      'id',
      withCut.map((f) => f.assembly_id as string),
    )
    .eq('status', 'ready');
  const uidOf = new Map((cuts ?? []).map((c) => [c.id, c.cf_stream_uid]));
  const out = new Map<string, string>();
  for (const f of withCut) {
    const uid = uidOf.get(f.assembly_id as string);
    if (uid) out.set(f.community_id, uid);
  }
  return out;
}

// ─── What the client does on the page ────────────────────────────────────────

async function reactionRow(pickId: string, communityId: string): Promise<ReactionRow | null> {
  const { data } = await createUncachedServiceClient()
    .from('community_pick_reactions')
    .select('*')
    .eq('pick_id', pickId)
    .eq('community_id', communityId)
    .maybeSingle();
  return data ?? null;
}

/** What came of something a client did: done, nothing there, or who are they? */
export type Did = 'ok' | 'not_found' | 'who';

/**
 * A heart, a pass or a note on one place of a list — a community, or a city
 * (phase916), whose answers are kept apart. It goes on this person's own list
 * (phase1636), which their first answer makes theirs.
 */
export async function react(
  code: string,
  communityId: string,
  change: {
    verdict?: PickVerdict | null | undefined;
    note?: string | null | undefined;
    /** Why a place was passed (phase1063); kept only while the answer is a pass. */
    passReason?: string | null | undefined;
  },
  visitor: Visitor,
): Promise<Did> {
  const link = await openByCode(code);
  if (!link) return 'not_found';
  const row = await ownList(link, visitor);
  if (row === 'ask') return 'who';
  if (!row.city_ids.includes(communityId) && !row.community_ids.includes(communityId))
    return 'not_found';
  const { browser } = visitor;
  if (change.verdict !== undefined || change.passReason !== undefined) {
    await logEvent(row.id, 'verdict', communityId, browser, {
      ...(change.verdict !== undefined ? { verdict: change.verdict } : {}),
      ...(change.passReason ? { reason: change.passReason } : {}),
    });
  }
  if (change.note !== undefined) await logEvent(row.id, 'note', communityId, browser);
  if (row.city_ids.includes(communityId)) {
    const city: Database['public']['Tables']['community_pick_city_reactions']['Insert'] = {
      pick_id: row.id,
      city_id: communityId,
      updated_at: new Date().toISOString(),
    };
    if (change.verdict !== undefined) {
      city.verdict = change.verdict;
      if (change.verdict !== 'pass') city.pass_reason = null;
    }
    if (change.passReason !== undefined) city.pass_reason = change.passReason || null;
    if (change.note !== undefined) city.note = change.note || null;
    const { error } = await createUncachedServiceClient()
      .from('community_pick_city_reactions')
      .upsert(city, { onConflict: 'pick_id,city_id' });
    if (error) throw new Error(`community_pick_city_reactions: ${error.message}`);
    return 'ok';
  }
  const upsert: Database['public']['Tables']['community_pick_reactions']['Insert'] = {
    pick_id: row.id,
    community_id: communityId,
    updated_at: new Date().toISOString(),
  };
  if (change.verdict !== undefined) {
    upsert.verdict = change.verdict;
    if (change.verdict !== 'pass') upsert.pass_reason = null;
  }
  if (change.passReason !== undefined) upsert.pass_reason = change.passReason || null;
  if (change.note !== undefined) upsert.note = change.note || null;
  // Given on the web page to a list an account has, a heart is in its Saved too
  // (phase1643). The app, signed in, keeps its own.
  const heartOf = change.verdict !== undefined && !visitor.user ? row.buyer_id : null;
  const liked = heartOf ? (await reactionRow(row.id, communityId))?.verdict === 'like' : false;
  const { error } = await createUncachedServiceClient()
    .from('community_pick_reactions')
    .upsert(upsert, { onConflict: 'pick_id,community_id' });
  if (error) throw new Error(`community_pick_reactions: ${error.message}`);
  const likes = change.verdict === 'like';
  if (heartOf && liked !== likes) await keepHeart(heartOf, communityId, likes);
  return 'ok';
}

/** The list opened, a tour played, a home opened — what the agent's page says the client did. */
export async function seen(
  code: string,
  what: {
    communityId?: string | undefined;
    watched?: boolean | undefined;
    homeId?: string | undefined;
  },
  visitor: Visitor,
): Promise<boolean> {
  const link = await openByCode(code);
  if (!link) return false;
  const db = createUncachedServiceClient();
  const now = new Date().toISOString();
  const { browser } = visitor;
  // The first thing a page says is that it opened: the browser it was handed
  // on from and this one are the same person from here on.
  if (!what.communityId) await handOn(link, visitor);
  const { at } = await standingAt(link, visitor);
  // Somebody with no list of their own yet has opened the link and nothing of
  // anybody's: a link for several says it was opened, a client's own list does not.
  const row = at.kind === 'mine' || at.kind === 'free' ? at.list : link;
  if (at.kind === 'ask' && !link.shared) {
    if (!what.communityId) await logEvent(link.id, 'open', null, browser);
    return true;
  }
  // A list its client has opened was sent, whatever the share sheet said of it
  // (phase1179): iOS calls some real shares dismissed, and the app now keeps a
  // list a draft until it knows better.
  const { error } = await db
    .from('community_picks')
    .update({ opened_at: now, ...(row.draft ? { draft: false } : {}) })
    .eq('id', row.id);
  if (error) throw new Error(`community_picks opened: ${error.message}`);
  const inList =
    what.communityId !== undefined &&
    (row.city_ids.includes(what.communityId) || row.community_ids.includes(what.communityId));
  if (!what.communityId) await logEvent(row.id, 'open', null, browser);
  else if (inList && what.watched) await logEvent(row.id, 'play', what.communityId, browser);
  else if (inList && what.homeId)
    await logEvent(row.id, 'home', what.communityId, browser, { home: what.homeId });
  // Whose tour it was is not known yet: the record has it, no list does.
  if (row.shared) return true;
  // A city's film played (phase916).
  if (what.communityId && what.watched && row.city_ids.includes(what.communityId)) {
    const { error: cErr } = await db
      .from('community_pick_city_reactions')
      .upsert(
        { pick_id: row.id, city_id: what.communityId, watched_at: now },
        { onConflict: 'pick_id,city_id' },
      );
    if (cErr) throw new Error(`community_pick_city_reactions seen: ${cErr.message}`);
    return true;
  }
  if (!what.communityId || !row.community_ids.includes(what.communityId)) return true;
  const before = await reactionRow(row.id, what.communityId);
  const upsert: Database['public']['Tables']['community_pick_reactions']['Insert'] = {
    pick_id: row.id,
    community_id: what.communityId,
  };
  if (what.watched) upsert.watched_at = now;
  if (what.homeId) upsert.opened_homes = withAdded(before?.opened_homes ?? [], [what.homeId]);
  if (!what.watched && !what.homeId) return true;
  const { error: rErr } = await db
    .from('community_pick_reactions')
    .upsert(upsert, { onConflict: 'pick_id,community_id' });
  if (rErr) throw new Error(`community_pick_reactions seen: ${rErr.message}`);
  return true;
}

/**
 * One line of what a client did on their page (phase1063), for the order of
 * things and the return visits. Awaited — a serverless function is frozen once
 * it has answered, and a write left running is lost — but never fatal: the
 * page's answers are saved by their own writes.
 */
async function logEvent(
  pickId: string,
  kind: 'open' | 'play' | 'watch' | 'map' | 'homes' | 'home' | 'view' | 'verdict' | 'note' | 'send',
  placeId: string | null,
  /** The page's id for the browser it is open in (phase1071); the app sends none. */
  browser: string | undefined,
  detail?: Record<string, string | number | null>,
): Promise<void> {
  const said = { ...detail, ...(browser ? { browser } : {}) };
  const { error } = await createUncachedServiceClient()
    .from('community_pick_events')
    .insert({
      pick_id: pickId,
      kind,
      place_id: placeId,
      detail: Object.keys(said).length > 0 ? said : null,
    });
  if (error) console.error('[picks] event', kind, error.message);
}

/** What only the page can tell: how far a tour was watched, the map or a community's homes opened, a card come on screen. */
export async function noted(code: string, event: PickEvent, visitor: Visitor): Promise<boolean> {
  const link = await openByCode(code);
  if (!link) return false;
  const { at } = await standingAt(link, visitor);
  const row = at.kind === 'mine' || at.kind === 'free' ? at.list : link;
  const place = event.placeId ?? null;
  if (place && !row.city_ids.includes(place) && !row.community_ids.includes(place)) return false;
  await logEvent(
    row.id,
    event.kind,
    place,
    event.browser,
    event.kind === 'watch' ? { pct: event.pct } : undefined,
  );
  return true;
}

/** The agent was told of this client's shortlist minutes ago: a heart moved since is no second mail. */
const TELL_AGAIN_MS = 10 * 60_000;
export const justTold = (toldAt: string | null, now: number): boolean =>
  toldAt !== null && now - Date.parse(toldAt) < TELL_AGAIN_MS;

/**
 * The client sends their answers to the agent (phase1063), on every list since
 * phase1636: the answers are already saved as given, so this marks the moment,
 * and the agent is told at once — `answer_told_at` keeps the half-hourly
 * notifier (`scripts/admin/notify-community-picks.ts`) from telling them again.
 * 'name' when they have not said who they are; `said` is the name they give.
 * 'blocked' where messages are off between the two (phase1645): a shortlist is
 * one. Sent again within minutes it is in their conversation at once, and the
 * notifier tells the agent, once, of what it came to.
 */
export async function answered(
  code: string,
  visitor: Visitor,
  said?: string | undefined,
): Promise<Did | 'name' | 'blocked'> {
  const link = await openByCode(code);
  if (!link) return 'not_found';
  let row = await ownList(link, visitor);
  if (row === 'ask') return 'who';
  if (row.unnamed) {
    if (!said) return 'name';
    const named = await claimName(link, visitor, { name: said });
    if (named === 'taken' || named === 'not_found') return 'who';
    row = named;
  }
  if (row.thread_id && (await isBlocked(row.thread_id))) return 'blocked';
  const given = (await reactionsOf([row.id])).filter((r) => r.verdict || r.note);
  if (given.length === 0) return 'not_found';
  const before = row.answered_at;
  // Pressed twice with nothing changed in between: the agent has it.
  if (before && given.every((r) => Date.parse(r.updated_at) <= Date.parse(before))) return 'ok';
  const now = new Date().toISOString();
  const later = justTold(row.answer_told_at, Date.now());
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    // A list its client has answered has reached them: no longer the agent's
    // draft, whichever way the link went out.
    .update({ answered_at: now, draft: false, ...(later ? {} : { answer_told_at: now }) })
    .eq('id', row.id);
  if (error) throw new Error(`community_picks answered: ${error.message}`);
  await logEvent(row.id, 'send', null, visitor.browser);
  const faces = await facesOf([row]);
  const answerOf = new Map(given.map((r) => [r.community_id, r]));
  tellOfAnswers({
    agentId: row.agent_id,
    threadId: row.thread_id,
    pickId: row.id,
    clientName: row.client_name,
    title: row.title,
    url: pickUrl(siteOrigin(), row.code),
    toldBefore: row.answer_told_at,
    later,
    answers: placeIds(row).flatMap((id): MailAnswer[] => {
      const r = answerOf.get(id);
      // One with no picture is not on the page yet: not a place they left unanswered.
      if (!r && !faces.covers.has(id)) return [];
      return [
        {
          name: faces.names.get(id) ?? 'A community',
          verdict: verdictOf(r?.verdict),
          reason: passWords(r),
          note: r?.note ?? null,
        },
      ];
    }),
  });
  return 'ok';
}

/**
 * The client follows a list by email. The homes there now count as told, so
 * the first mail is about a home listed after this.
 */
export async function follow(code: string, email: string, visitor: Visitor): Promise<boolean> {
  const link = await openByCode(code);
  if (!link) return false;
  const { at } = await standingAt(link, visitor);
  const row = at.kind === 'mine' || at.kind === 'free' ? at.list : link;
  const homes = await activeHomes(row.community_ids);
  const { error } = await createUncachedServiceClient()
    .from('community_pick_follows')
    .upsert(
      { pick_id: row.id, email, told: homes.map((h) => h.id), stopped_at: null },
      { onConflict: 'pick_id,email' },
    );
  if (error) throw new Error(`community_pick_follows: ${error.message}`);
  return true;
}

/** The unsubscribe link. False when the token names nothing. */
export async function unfollow(token: string): Promise<boolean> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_pick_follows')
    .update({ stopped_at: new Date().toISOString() })
    .eq('token', token)
    .select('id');
  if (error) throw new Error(`community_pick_follows stop: ${error.message}`);
  return (data ?? []).length > 0;
}

// ─── The client in the app ───────────────────────────────────────────────────

/**
 * The lists a signed-in buyer has (phase912; owner: 「buyer login后应该能
 * 看到share给他的community picks」, then 「a + b」): those whose Follow used the
 * account's email (A), and those they opened in the app signed in (B, phase931,
 * `community_pick_buyers`). Closed ones left out. A follow stopped by the
 * unsubscribe link still counts — it stopped the emails, not the list.
 */
export async function picksForBuyer(userId: string, email: string | null): Promise<BuyerPick[]> {
  const db = createUncachedServiceClient();
  const [{ data: follows, error }, { data: opened, error: openedError }] = await Promise.all([
    email
      ? db.from('community_pick_follows').select('pick_id').eq('email', email.trim().toLowerCase())
      : Promise.resolve({ data: [] as { pick_id: string }[], error: null }),
    db.from('community_pick_buyers').select('pick_id').eq('user_id', userId),
  ]);
  if (error) throw new Error(`community_pick_follows read: ${error.message}`);
  if (openedError) throw new Error(`community_pick_buyers read: ${openedError.message}`);
  const ids = [...new Set([...(follows ?? []), ...(opened ?? [])].map((f) => f.pick_id))];
  if (ids.length === 0) return [];
  const { data: rows, error: rowsError } = await db
    .from('community_picks')
    .select('id, code, title, agent_id, community_ids, city_ids, sent_at')
    .in('id', ids)
    .is('closed_at', null);
  if (rowsError) throw new Error(`community_picks read: ${rowsError.message}`);
  if (!rows || rows.length === 0) return [];
  const [{ data: agentRows }, reactions, { covers }] = await Promise.all([
    db
      .from('agents')
      .select('id, name, headshot_url, brokerage')
      .in('id', [...new Set(rows.map((r) => r.agent_id))]),
    reactionsOf(rows.map((r) => r.id)),
    facesOf(rows),
  ]);
  const agents = new Map(
    (agentRows ?? []).map((a) => [
      a.id,
      { id: a.id, name: a.name, photoUrl: a.headshot_url, brokerage: a.brokerage },
    ]),
  );
  return buyerPicks(rows, agents, reactions, covers, siteOrigin());
}

// ─── What a card opens under its figures (phase923) ──────────────────────────

/**
 * The Highlights, Map and Tools of one place of an open list — the page the
 * app shows after that place's film, read by the builders the app's own
 * routes use (`/api/mobile/community/<id>/around?film=1`,
 * `/api/mobile/city/<slug>/around`). Null when the list is closed or does not
 * hold the place. Shaped by `./explore.ts`, in the list's language.
 */
export async function placeExplore(code: string, placeId: string): Promise<PickExplore | null> {
  const row = await openByCode(code);
  if (!row) return null;
  if (row.community_ids.includes(placeId)) {
    const around = await fetchCommunityAround(placeId, { withFilm: true });
    return around ? sayExplore(shapeExplore(around), langOfRow(row)) : null;
  }
  if (!row.city_ids.includes(placeId)) return null;
  // A list names a city by its unit ("city:suwanee-ga"); its page by the city's slug.
  const { data: city, error } = await createUncachedServiceClient()
    .from('cities')
    .select('slug')
    .eq('geo_unit_id', placeId)
    .maybeSingle();
  if (error) throw new Error(`cities read: ${error.message}`);
  if (!city) return null;
  const around = await fetchCityAround(city.slug);
  return around ? sayExplore(shapeExplore(around), langOfRow(row)) : null;
}

/** The list a link names, when this account's agent made it (phase1122); null for anyone else. */
export async function ownPick(
  code: string,
  userId: string,
): Promise<{ id: string; draft: boolean } | null> {
  const [row, agent] = await Promise.all([pickByCode(code), agentOf(userId)]);
  return row && agent?.id === row.agent_id ? { id: row.id, draft: row.draft } : null;
}

/**
 * A signed-in buyer opened this list in the app (phase931): it is theirs from
 * now on, under FROM YOUR AGENT, and the agent's client and the buyer's account
 * are one person (phase1137). Not for the agent who made it, nor a closed list.
 * Null when the link names nothing open. Since phase1643 the web page does it
 * too, for an account made there; `kept` is whether the list is theirs now, and
 * `threadId` their conversation with the agent, which Message opens (phase1646).
 *
 * No name is compared any more (phase1636; owner: 「不再比对名字」): the account
 * that opens a client's own link is that client, until the agent says it is
 * not. What the agent wrote to the name while it had no account waits to be
 * opened (`openWaitingFor`): a link can be forwarded, and a message is theirs.
 */
export async function claimPick(
  code: string,
  visitor: Visitor,
): Promise<{ kept: boolean; threadId: string | null } | null> {
  const { user } = visitor;
  const [link, agent] = await Promise.all([openByCode(code), user ? agentOf(user.id) : null]);
  if (!link) return null;
  const list = agent?.id === link.agent_id ? null : await claim(link, visitor);
  return { kept: list !== null, threadId: list?.thread_id ?? null };
}

/** A person says who they are at this link (phase1636): see `claimName`. */
export async function sayWho(
  code: string,
  visitor: Visitor,
  say: { id: string } | { name: string },
): Promise<'ok' | 'taken' | 'not_found'> {
  const link = await openByCode(code);
  if (!link) return 'not_found';
  const list = await claimName(link, visitor, say);
  return typeof list === 'string' ? list : 'ok';
}

/**
 * The client opens what the agent wrote to them before they had an account
 * (phase1636): it is in their conversation from then on. The conversation's id,
 * or null when nothing waits for them.
 */
export async function openWaitingFor(
  code: string,
  user: { id: string; name: string | null },
): Promise<string | null> {
  const link = await openByCode(code);
  if (!link) return null;
  const { at } = await standingAt(link, { user });
  if (at.kind !== 'mine' || at.list.unnamed || !at.list.thread_id) return null;
  const waiting = await waitingFor(at.list.agent_id, keyOf(at.list));
  if (waiting) await adoptWaiting(waiting, at.list.thread_id);
  return at.list.thread_id;
}
