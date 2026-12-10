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
import { agentCard } from '@/lib/agent-films/server';
import { findCommunities } from '@/lib/feed/finder';
import { loadCatalogue } from '@/lib/feed/ranked/catalogue';
import { streamManifestUrl, streamPosterUrl } from '@/lib/feed/vertical-videos';
import { remotePhotosOf } from '@/lib/listings/remote-photos';
import { siteOrigin } from '@/lib/share/app-links';
import { fetchSiteData, tourFigures } from '@/lib/site/data';
import type { Database, Json } from '@/lib/supabase/database.types';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { photoPublicUrl } from '@/lib/supabase/storage';
import type { PickFilters } from '@/lib/zod/community-picks';
import type { FinderKind, PriceBand } from '@percho/shared/finder';
import {
  criteriaWords,
  defaultTitle,
  inBudget,
  newHomes,
  pickCode,
  pickUrl,
  withAdded,
} from './rules';

type PickRow = Database['public']['Tables']['community_picks']['Row'];
type ReactionRow = Database['public']['Tables']['community_pick_reactions']['Row'];

/** Every filmed community, at the widest stage: an agent picks from all of them. */
const AGENT_STAGE = 4;

// ─── Communities and homes ───────────────────────────────────────────────────

export type PickTile = {
  id: string;
  slug: string;
  name: string;
  /** "Suwanee, GA" */
  place: string;
  cover: string;
  /** The card's asking price, "$538K"; null when the card has none. */
  price: string | null;
  /** The card's other figures: "A+ schools", "6 min to I-85". */
  facts: string[];
  /** Active homes there in the list's budget. */
  homes: number;
  /** All Active homes there. */
  homesAll: number;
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
};

/** The Active homes in these communities, cheapest first. */
export async function activeHomes(communityIds: readonly string[]): Promise<PickHome[]> {
  if (communityIds.length === 0) return [];
  const db = createUncachedServiceClient();
  const { data, error } = await db
    .from('listings')
    .select(
      'id, community_id, price, beds, baths, sqft, address, mls_number, external_office, remote_photos, cover_url, created_at, fmls_synced_at, source, source_id',
    )
    .in('community_id', [...communityIds])
    .eq('status', 'active')
    .order('price', { ascending: true, nullsFirst: false });
  if (error) throw new Error(`listings: ${error.message}`);
  const rows = data ?? [];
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
  return rows.flatMap((r) =>
    r.community_id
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
          },
        ]
      : [],
  );
}

const bandsOf = (filters: Json): PriceBand[] => {
  const price = (filters as { price?: unknown } | null)?.price;
  return Array.isArray(price) ? (price as PriceBand[]) : [];
};

/** The communities that pass the conditions, as tiles, with their homes in budget counted. */
export async function previewPicks(filters: PickFilters, kind: FinderKind): Promise<PickTile[]> {
  const { communities } = await loadCatalogue({ stage: AGENT_STAGE, homes: false });
  const ids = findCommunities(communities, filters, kind);
  const byId = new Map(communities.map((c) => [c.id, c]));
  const homes = await activeHomes(ids);
  return ids.flatMap((id) => {
    const c = byId.get(id);
    if (!c) return [];
    const here = homes.filter((h) => h.communityId === id);
    return [
      {
        id,
        slug: c.slug,
        name: c.name,
        place: `${c.city}, ${c.state}`,
        cover: c.heroUrl,
        ...tourFigures(c.glance),
        homes: here.filter((h) => inBudget(h.price, filters.price)).length,
        homesAll: here.length,
      },
    ];
  });
}

/** Tiles for the communities a list holds, in its order; one no longer filmed drops out. */
async function tilesFor(ids: readonly string[], bands: readonly PriceBand[], homes: PickHome[]) {
  const { communities } = await loadCatalogue({ stage: AGENT_STAGE, homes: false });
  const byId = new Map(communities.map((c) => [c.id, c]));
  return ids.flatMap((id): PickTile[] => {
    const c = byId.get(id);
    if (!c) return [];
    const here = homes.filter((h) => h.communityId === id);
    return [
      {
        id,
        slug: c.slug,
        name: c.name,
        place: `${c.city}, ${c.state}`,
        cover: c.heroUrl,
        ...tourFigures(c.glance),
        homes: here.filter((h) => inBudget(h.price, bands)).length,
        homesAll: here.length,
      },
    ];
  });
}

// ─── The agent's side ────────────────────────────────────────────────────────

export type PickListItem = {
  id: string;
  code: string;
  url: string;
  clientName: string;
  title: string;
  communities: number;
  liked: number;
  passed: number;
  notes: number;
  watched: number;
  openedAt: string | null;
  /** Homes in budget the client has not been sent. */
  newHomes: number;
  closed: boolean;
  createdAt: string;
};

export type PickReaction = {
  verdict: 'like' | 'pass' | null;
  note: string | null;
  watchedAt: string | null;
  openedHomes: { id: string; address: string | null }[];
};

export type PickDetail = PickListItem & {
  note: string | null;
  filters: Json;
  kind: string;
  watchNew: boolean;
  sentAt: string;
  places: (PickTile & { reaction: PickReaction | null })[];
  /** The new homes, cheapest first. */
  fresh: PickHome[];
  /** Clients following by email. */
  followers: number;
};

const PICK_COLUMNS =
  'id, code, agent_id, client_name, title, note, filters, kind, community_ids, watch_new, homes_sent, homes_skipped, homes_new, agent_told, sent_at, opened_at, closed_at, created_at, updated_at';

async function reactionsOf(pickIds: readonly string[]): Promise<ReactionRow[]> {
  if (pickIds.length === 0) return [];
  const { data } = await createUncachedServiceClient()
    .from('community_pick_reactions')
    .select('*')
    .in('pick_id', [...pickIds]);
  return data ?? [];
}

function listItem(row: PickRow, reactions: readonly ReactionRow[], fresh: number): PickListItem {
  const mine = reactions.filter(
    (r) => r.pick_id === row.id && row.community_ids.includes(r.community_id),
  );
  return {
    id: row.id,
    code: row.code,
    url: pickUrl(siteOrigin(), row.code),
    clientName: row.client_name,
    title: row.title,
    communities: row.community_ids.length,
    liked: mine.filter((r) => r.verdict === 'like').length,
    passed: mine.filter((r) => r.verdict === 'pass').length,
    notes: mine.filter((r) => r.note).length,
    watched: mine.filter((r) => r.watched_at).length,
    openedAt: row.opened_at,
    newHomes: fresh,
    closed: row.closed_at !== null,
    createdAt: row.created_at,
  };
}

/** The new homes of a list: in budget, in its communities, neither sent nor passed over. */
export function freshHomes(
  row: Pick<PickRow, 'filters' | 'community_ids' | 'homes_sent' | 'homes_skipped'>,
  homes: readonly PickHome[],
): PickHome[] {
  const bands = bandsOf(row.filters);
  const budget = homes.filter(
    (h) => row.community_ids.includes(h.communityId) && inBudget(h.price, bands),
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

export async function listPicks(agentId: string): Promise<PickListItem[]> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_picks')
    .select(PICK_COLUMNS)
    .eq('agent_id', agentId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(`community_picks: ${error.message}`);
  const rows = (data ?? []) as PickRow[];
  const [reactions, homes] = await Promise.all([
    reactionsOf(rows.map((r) => r.id)),
    activeHomes([...new Set(rows.filter((r) => !r.closed_at).flatMap((r) => r.community_ids))]),
  ]);
  return rows.map((r) => listItem(r, reactions, r.closed_at ? 0 : freshHomes(r, homes).length));
}

async function ownRow(agentId: string, id: string): Promise<PickRow | null> {
  const { data } = await createUncachedServiceClient()
    .from('community_picks')
    .select(PICK_COLUMNS)
    .eq('id', id)
    .eq('agent_id', agentId)
    .maybeSingle();
  return (data as PickRow | null) ?? null;
}

export async function pickDetail(agentId: string, id: string): Promise<PickDetail | null> {
  const row = await ownRow(agentId, id);
  if (!row) return null;
  const db = createUncachedServiceClient();
  const [reactions, homes, follows] = await Promise.all([
    reactionsOf([row.id]),
    activeHomes(row.community_ids),
    db
      .from('community_pick_follows')
      .select('id', { count: 'exact', head: true })
      .eq('pick_id', row.id)
      .is('stopped_at', null),
  ]);
  const bands = bandsOf(row.filters);
  const tiles = await tilesFor(row.community_ids, bands, homes);
  const addressOf = new Map(homes.map((h) => [h.id, h.address]));
  const fresh = row.closed_at ? [] : freshHomes(row, homes);
  return {
    ...listItem(row, reactions, fresh.length),
    note: row.note,
    filters: row.filters,
    kind: row.kind,
    watchNew: row.watch_new,
    sentAt: row.sent_at,
    places: tiles.map((t) => {
      const r = reactions.find((x) => x.community_id === t.id);
      return {
        ...t,
        reaction: r
          ? {
              verdict: r.verdict === 'like' || r.verdict === 'pass' ? r.verdict : null,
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
    fresh,
    followers: follows.count ?? 0,
  };
}

export type PickCreate = {
  clientName: string;
  title?: string | undefined;
  note?: string | undefined;
  filters: PickFilters;
  kind: FinderKind;
  communityIds: string[];
  watchNew: boolean;
};

/**
 * A new list. The homes in budget it holds now count as sent — the client
 * sees them on the page — so only homes listed afterwards are new.
 */
export async function createPick(agentId: string, input: PickCreate): Promise<PickDetail> {
  const homes = await activeHomes(input.communityIds);
  const db = createUncachedServiceClient();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await db
      .from('community_picks')
      .insert({
        code: pickCode(),
        agent_id: agentId,
        client_name: input.clientName,
        title: input.title || defaultTitle(input.filters),
        note: input.note || null,
        filters: input.filters as unknown as Json,
        kind: input.kind,
        community_ids: [...new Set(input.communityIds)],
        watch_new: input.watchNew,
        homes_sent: homes.filter((h) => inBudget(h.price, input.filters.price)).map((h) => h.id),
      })
      .select('id')
      .single();
    // A code already taken (unique violation): draw another.
    if (error?.code === '23505') continue;
    if (error || !data) throw new Error(`community_picks insert: ${error?.message}`);
    const detail = await pickDetail(agentId, data.id);
    if (!detail) throw new Error('community_picks: the new row was not read back');
    return detail;
  }
  throw new Error('community_picks: no free code');
}

export type PickPatch = {
  clientName?: string | undefined;
  title?: string | undefined;
  note?: string | null | undefined;
  communityIds?: string[] | undefined;
  watchNew?: boolean | undefined;
  closed?: boolean | undefined;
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
  if (patch.communityIds !== undefined) {
    const ids = [...new Set(patch.communityIds)];
    // A community added later comes with the homes in budget it has now, as
    // a new list would; only homes listed after that are new.
    const added = ids.filter((c) => !row.community_ids.includes(c));
    if (added.length > 0) {
      const bands = bandsOf(row.filters);
      const there = (await activeHomes(added)).filter((h) => inBudget(h.price, bands));
      update.homes_sent = withAdded(
        row.homes_sent,
        there.map((h) => h.id),
      );
    }
    update.community_ids = ids;
  }
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    .update(update)
    .eq('id', id)
    .eq('agent_id', agentId);
  if (error) throw new Error(`community_picks update: ${error.message}`);
  return pickDetail(agentId, id);
}

export async function deletePick(agentId: string, id: string): Promise<boolean> {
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
 * The agent sent some new homes (by the share sheet, with the list's link)
 * and passed over the rest: the sent ones are NEW on the client's page until
 * the next batch.
 */
export async function sendHomes(
  agentId: string,
  id: string,
  sent: readonly string[],
  skipped: readonly string[],
): Promise<PickDetail | null> {
  const row = await ownRow(agentId, id);
  if (!row) return null;
  const update: Database['public']['Tables']['community_picks']['Update'] = {
    homes_sent: withAdded(row.homes_sent, sent),
    homes_skipped: withAdded(row.homes_skipped, skipped),
    updated_at: new Date().toISOString(),
  };
  if (sent.length > 0) {
    update.homes_new = [...sent];
    update.sent_at = new Date().toISOString();
  }
  const { error } = await createUncachedServiceClient()
    .from('community_picks')
    .update(update)
    .eq('id', id)
    .eq('agent_id', agentId);
  if (error) throw new Error(`community_picks send: ${error.message}`);
  return pickDetail(agentId, id);
}

// ─── The client's page ───────────────────────────────────────────────────────

/** The list a link names, open or closed. */
export async function pickByCode(code: string): Promise<PickRow | null> {
  const { data } = await createUncachedServiceClient()
    .from('community_picks')
    .select(PICK_COLUMNS)
    .eq('code', code)
    .maybeSingle();
  return (data as PickRow | null) ?? null;
}

export type PickPageHome = PickHome & { isNew: boolean };

export type PickPagePlace = PickTile & {
  film: { url: string; poster: string } | null;
  /** In budget, cheapest first; NEW ones first. */
  homesInBudget: PickPageHome[];
  reaction: { verdict: 'like' | 'pass' | null; note: string | null };
};

export type PickPage =
  | { closed: true; agentName: string }
  | {
      closed: false;
      code: string;
      clientName: string;
      title: string;
      note: string | null;
      criteria: string[];
      agent: ReturnType<typeof agentCard>;
      places: PickPagePlace[];
    };

export async function pickPage(code: string): Promise<PickPage | null> {
  const row = await pickByCode(code);
  if (!row) return null;
  const db = createUncachedServiceClient();
  const { data: agentRow } = await db
    .from('agents')
    .select('id,slug,name,brokerage,phone,email,license_no,headshot_url,voice_id,super_admin')
    .eq('id', row.agent_id)
    .maybeSingle();
  if (!agentRow) return null;
  if (row.closed_at) return { closed: true, agentName: agentRow.name };

  const bands = bandsOf(row.filters);
  const [homes, reactions, site, spotlights] = await Promise.all([
    activeHomes(row.community_ids),
    reactionsOf([row.id]),
    fetchSiteData(),
    agentSpotlights(row.agent_id, row.community_ids),
  ]);
  const tiles = await tilesFor(row.community_ids, bands, homes);
  const tourBySlug = new Map(site.tours.map((t) => [t.slug, t]));
  const fresh = new Set(row.homes_new);
  const places = tiles.flatMap((t): PickPagePlace[] => {
    // The agent's own Spotlight of it, else the film the app plays.
    const own = spotlights.get(t.id);
    const tour = tourBySlug.get(t.slug);
    const film = own
      ? { url: streamManifestUrl(own), poster: streamPosterUrl(own) }
      : tour
        ? { url: tour.videoUrl, poster: tour.posterUrl }
        : null;
    const r = reactions.find((x) => x.community_id === t.id);
    const inBudgetHomes = homes
      .filter((h) => h.communityId === t.id && inBudget(h.price, bands))
      .map((h) => ({ ...h, isNew: fresh.has(h.id) }))
      .sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return [
      {
        ...t,
        film,
        homesInBudget: inBudgetHomes,
        reaction: {
          verdict: r?.verdict === 'like' || r?.verdict === 'pass' ? r.verdict : null,
          note: r?.note ?? null,
        },
      },
    ];
  });
  return {
    closed: false,
    code: row.code,
    clientName: row.client_name,
    title: row.title,
    note: row.note,
    criteria: criteriaWords(row.filters as Partial<PickFilters> | null),
    agent: agentCard(agentRow as AgentRow),
    places,
  };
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

/** The open list a link names; a closed one takes nothing more. */
async function openByCode(code: string): Promise<PickRow | null> {
  const row = await pickByCode(code);
  return row && !row.closed_at ? row : null;
}

async function reactionRow(pickId: string, communityId: string): Promise<ReactionRow | null> {
  const { data } = await createUncachedServiceClient()
    .from('community_pick_reactions')
    .select('*')
    .eq('pick_id', pickId)
    .eq('community_id', communityId)
    .maybeSingle();
  return data ?? null;
}

/** A heart, a pass or a note on one community of a list. False when the link or the community is not there. */
export async function react(
  code: string,
  communityId: string,
  change: { verdict?: 'like' | 'pass' | null | undefined; note?: string | null | undefined },
): Promise<boolean> {
  const row = await openByCode(code);
  if (!row || !row.community_ids.includes(communityId)) return false;
  const upsert: Database['public']['Tables']['community_pick_reactions']['Insert'] = {
    pick_id: row.id,
    community_id: communityId,
    updated_at: new Date().toISOString(),
  };
  if (change.verdict !== undefined) upsert.verdict = change.verdict;
  if (change.note !== undefined) upsert.note = change.note || null;
  const { error } = await createUncachedServiceClient()
    .from('community_pick_reactions')
    .upsert(upsert, { onConflict: 'pick_id,community_id' });
  if (error) throw new Error(`community_pick_reactions: ${error.message}`);
  return true;
}

/** The list opened, a tour played, a home opened — what the agent's page says the client did. */
export async function seen(
  code: string,
  what: {
    communityId?: string | undefined;
    watched?: boolean | undefined;
    homeId?: string | undefined;
  },
): Promise<boolean> {
  const row = await openByCode(code);
  if (!row) return false;
  const db = createUncachedServiceClient();
  const now = new Date().toISOString();
  const { error } = await db.from('community_picks').update({ opened_at: now }).eq('id', row.id);
  if (error) throw new Error(`community_picks opened: ${error.message}`);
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
 * The client follows a list by email. The homes there now count as told, so
 * the first mail is about a home listed after this.
 */
export async function follow(code: string, email: string): Promise<boolean> {
  const row = await openByCode(code);
  if (!row) return false;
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
