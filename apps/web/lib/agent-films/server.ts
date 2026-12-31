import {
  fetchVerticalVideos,
  streamManifestUrl,
  streamPosterUrl,
} from '@/lib/feed/vertical-videos';
import { runAssemble } from '@/lib/poi/tour-steps/assemble';
import { COMMUNITY_TOUR } from '@/lib/poi/tour-steps/scope';
import { getRun } from '@/lib/poi/tour-steps/shared';
import {
  type CutDetails,
  type CutRow,
  RETRY_AFTER_S,
  cutAnswer,
  cutKey,
  endCardTrim,
} from '@/lib/share/share-cut';
/**
 * The reads and writes behind the app's agent routes (`/api/mobile/agent/*`,
 * phase426). Every caller is the iOS app with its session token; the token
 * names the only user a call may act for, and every write then goes through
 * the service role — the tables have no client write policies (migration
 * 20261128100000).
 *
 * The service role is used only after `requireAgent` / `requireUser` has
 * verified the token (CLAUDE.md §3 rule 7).
 */
import type { Row } from '@/lib/supabase/rows';
import {
  createAnonClient,
  createServiceClient,
  createUncachedServiceClient,
} from '@/lib/supabase/server';
import { BUYER_NAME_MAX } from '@percho/shared/messages';
import { NextResponse } from 'next/server';
import {
  type FilmLine,
  type FilmStatus,
  type MediaSummary,
  filmLine,
  missing,
  remakeState,
} from './rules';

export type MobileUser = {
  id: string;
  email: string | null;
  /** What they gave as their name, with Apple, Google or in the app; null when they gave none. */
  name: string | null;
};
export type AgentRow = Pick<
  Row<'agents'>,
  | 'id'
  | 'slug'
  | 'name'
  | 'brokerage'
  | 'phone'
  | 'email'
  | 'license_no'
  | 'headshot_url'
  | 'voice_id'
  | 'super_admin'
>;

const AGENT_COLUMNS =
  'id,slug,name,brokerage,phone,email,license_no,headshot_url,voice_id,super_admin';

/**
 * Whose Spotlight a caller acts on (phase475): their own — or, for the super
 * admin, the Spotlight's own agent, so the owner can open and manage an
 * agent's test Spotlights from his phone (「把我设置super admin账号 可以access
 * 她的测试数据」). Every per-Spotlight route reads the film through this id.
 */
export async function actingAgentId(agent: AgentRow, filmId: string): Promise<string> {
  if (!agent.super_admin) return agent.id;
  const { data } = await createServiceClient()
    .from('agent_films')
    .select('agent_id')
    .eq('id', filmId)
    .maybeSingle();
  return data?.agent_id ?? agent.id;
}

/** The signed-in user behind a request's bearer token, or null. */
export async function mobileUser(req: Request): Promise<MobileUser | null> {
  const header = req.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return null;
  const { data, error } = await createAnonClient().auth.getUser(header.slice('Bearer '.length));
  if (error || !data.user) return null;
  const { full_name, name } = data.user.user_metadata as { full_name?: unknown; name?: unknown };
  return {
    id: data.user.id,
    email: data.user.email ?? null,
    name: nameOf(full_name) ?? nameOf(name),
  };
}

const nameOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, BUYER_NAME_MAX) : null;

export async function agentOf(userId: string): Promise<AgentRow | null> {
  const { data } = await createServiceClient()
    .from('agents')
    .select(AGENT_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  return (data as AgentRow | null) ?? null;
}

export const unauthorized = () => NextResponse.json({ error: 'sign_in_required' }, { status: 401 });
export const notAgent = () => NextResponse.json({ error: 'not_agent' }, { status: 403 });

/** The calling agent, or the response to send instead. */
export async function requireAgent(
  req: Request,
): Promise<{ user: MobileUser; agent: AgentRow } | { response: NextResponse }> {
  const user = await mobileUser(req);
  if (!user) return { response: unauthorized() };
  const agent = await agentOf(user.id);
  if (!agent) return { response: notAgent() };
  return { user, agent };
}

/** The agent as the app shows them: their card. */
export function agentCard(a: AgentRow) {
  return {
    id: a.id,
    /** For the Spotlight's share link: `/watch/c/<community>?agent=<slug>`. */
    slug: a.slug,
    name: a.name,
    brokerage: a.brokerage,
    phone: a.phone,
    email: a.email,
    licence: a.license_no,
    photoUrl: a.headshot_url,
    /** The agent has recorded a voice; their Spotlights may be narrated in it. */
    hasVoice: a.voice_id !== null,
  };
}

export type MatchedPlace = Pick<Row<'communities'>, 'id' | 'name' | 'city' | 'state'> & {
  slug?: string;
};

/** `match_community` for one point: the community it is in, or null. */
export async function matchPoint(lat: number, lng: number): Promise<MatchedPlace | null> {
  const { data } = await createServiceClient().rpc('match_community', { p_lat: lat, p_lng: lng });
  const m = data?.[0];
  return m ? { id: m.community_id, name: m.name, city: m.city, state: m.state } : null;
}

/**
 * Whether the community already has a ready film of Percho's own — an
 * agent's Spotlight cut there does not count (phase442).
 */
export async function hasFilm(communityId: string): Promise<boolean> {
  const { count } = await createServiceClient()
    .from('tour_assemblies')
    .select('id', { count: 'exact', head: true })
    .eq('community_id', communityId)
    .eq('status', 'ready')
    .is('agent_film_id', null);
  return (count ?? 0) > 0;
}

/** The agent a feed card credits, and how a buyer reaches them (phase442). */
export type SpotlightBy = {
  /** Whom a message in the app goes to (phase1137); not set when the agent has no account. */
  agentId?: string;
  name: string;
  brokerage: string | null;
  phone: string | null;
  email: string;
  photoUrl: string | null;
  /**
   * The agent's account carries their card (`agents.video_share_enabled`,
   * the paid part). Without it a shared page names them in one line and
   * gives no way to reach them (owner 2026-12-03, phase637: 「走丙」). A
   * shared file without it does not name them at all.
   */
  carded?: boolean;
  /** Their films go out without Percho's mark (`agents.watermark_off`, phase932, paid). */
  markOff?: boolean;
};

/**
 * What a shared page shows of an agent: the whole card when their account
 * carries it; otherwise their name and brokerage only — no photo, phone or
 * email leaves the server.
 */
export function linkAgent<T extends SpotlightBy>(by: T, credit: string) {
  return by.carded
    ? { ...by, carded: true as const, credit }
    : {
        name: by.name,
        brokerage: by.brokerage,
        phone: null,
        email: '',
        photoUrl: null,
        carded: false as const,
        markOff: by.markOff === true,
        credit,
      };
}

/**
 * Spotlight id → the agent to credit on the card, for the Spotlights that are
 * a community's film (`HeroVideoIndex.agentFilmByCommunity`). A Spotlight
 * whose agent turned "show my name" off is left out: the card then credits
 * no one, as the film itself does.
 */
export async function spotlightCredits(
  agentFilmIds: readonly string[],
): Promise<Map<string, SpotlightBy>> {
  const out = new Map<string, SpotlightBy>();
  if (agentFilmIds.length === 0) return out;
  const { data } = await createServiceClient()
    .from('agent_films')
    .select(
      'id, show_name, agents(id, user_id, name, brokerage, phone, email, headshot_url, video_share_enabled, watermark_off)',
    )
    .in('id', [...agentFilmIds])
    .eq('active', true);
  for (const row of data ?? []) {
    const a = row.agents;
    if (!row.show_name || !a) continue;
    out.set(row.id, {
      ...(a.user_id ? { agentId: a.id } : {}),
      name: a.name,
      brokerage: a.brokerage,
      phone: a.phone,
      email: a.email,
      photoUrl: a.headshot_url,
      carded: a.video_share_enabled === true,
      markOff: a.watermark_off === true,
    });
  }
  return out;
}

/**
 * The agent a shared link names (`/watch/…?agent=<slug>`), as the card under
 * the film — or null for a value that names no agent.
 */
export async function sharingAgent(
  slug: string | undefined,
): Promise<(SpotlightBy & { id: string }) | null> {
  if (!slug || !/^[a-z0-9-]{1,64}$/.test(slug)) return null;
  const { data: a } = await createUncachedServiceClient()
    .from('agents')
    .select('id,name,brokerage,phone,email,headshot_url,video_share_enabled,watermark_off')
    .eq('slug', slug)
    .maybeSingle();
  if (!a) return null;
  return {
    id: a.id,
    name: a.name,
    brokerage: a.brokerage,
    phone: a.phone,
    email: a.email,
    photoUrl: a.headshot_url,
    carded: a.video_share_enabled === true,
    markOff: a.watermark_off === true,
  };
}

type FilmRow = Pick<
  Row<'agent_films'>,
  | 'id'
  | 'community_id'
  | 'status'
  | 'rejection_reason'
  | 'submitted_at'
  | 'live_at'
  | 'created_at'
  | 'assembly_id'
  | 'show_name'
  | 'narration'
  | 'remake_requested_at'
  | 'active'
  | 'portrait'
  | 'agent_id'
>;
type MediaRow = Pick<
  Row<'agent_film_media'>,
  | 'id'
  | 'film_id'
  | 'kind'
  | 'status'
  | 'reason'
  | 'storage_path'
  | 'cf_video_id'
  | 'in_community'
  | 'lat'
  | 'duration_s'
  | 'created_at'
>;

const FILM_COLUMNS =
  'id,community_id,status,rejection_reason,submitted_at,live_at,created_at,assembly_id,show_name,narration,remake_requested_at,active,portrait,agent_id';
const MEDIA_COLUMNS =
  'id,film_id,kind,status,reason,storage_path,cf_video_id,in_community,lat,duration_s,created_at';

export function summarise(media: readonly MediaRow[]): MediaSummary {
  const usable = media.filter((m) => m.status === 'uploaded' || m.status === 'ready');
  return {
    usable: usable.length,
    located: usable.filter((m) => m.lat !== null).length,
    inside: usable.filter((m) => m.in_community).length,
  };
}

export type FilmListItem = {
  id: string;
  community: { id: string; name: string; city: string | null; state: string };
  status: FilmStatus;
  line: FilmLine;
  items: number;
  coverUrl: string | null;
};

/**
 * Square thumbnails the app may show for an hour (phase441). Storage resizes
 * on the way out: a 300 px square is ~17 KB where the upload is up to 1 MB —
 * ten originals on a phone network left the Spotlight page's grid blank
 * (owner 2026-11-29: 「底下还是没有显示照片和视频」). `full` signs the same
 * photos at screen size instead, for the viewer a tap opens (phase445).
 */
async function signedUrls(
  paths: readonly string[],
  size: 'thumb' | 'full' = 'thumb',
): Promise<Map<string, string>> {
  const bucket = createServiceClient().storage.from('agent-uploads');
  const transform =
    size === 'thumb'
      ? { width: 300, height: 300, resize: 'cover' as const }
      : { width: 1600, resize: 'contain' as const };
  const signed = await Promise.all(
    paths.map(async (path) => {
      const { data } = await bucket.createSignedUrl(path, 3600, { transform });
      return [path, data?.signedUrl] as const;
    }),
  );
  return new Map(signed.flatMap(([path, url]) => (url ? [[path, url] as const] : [])));
}

/**
 * The poster of each film's cut, where one is ready — read in one query
 * (phase1601): the list asked once a film, and for a signed photo it then did
 * not show.
 */
async function filmPosters(
  films: readonly { id: string; assembly_id: string | null }[],
): Promise<Map<string, string>> {
  const ids = [...new Set(films.flatMap((f) => (f.assembly_id ? [f.assembly_id] : [])))];
  if (ids.length === 0) return new Map();
  const { data } = await createServiceClient()
    .from('tour_assemblies')
    .select('id,cf_stream_uid,status')
    .in('id', ids);
  const uidOf = new Map(
    (data ?? []).flatMap((a) =>
      a.cf_stream_uid && a.status === 'ready' ? [[a.id, a.cf_stream_uid] as const] : [],
    ),
  );
  return new Map(
    films.flatMap((f) => {
      const uid = f.assembly_id ? uidOf.get(f.assembly_id) : undefined;
      return uid ? [[f.id, streamPosterUrl(uid)] as const] : [];
    }),
  );
}

/**
 * The cut a Spotlight names (`assembly_id`), when it is ready: what its page
 * plays. Null until Percho has made one.
 */
async function filmVideo(
  assemblyId: string | null,
): Promise<{ url: string; poster: string; cutAt: string } | null> {
  if (!assemblyId) return null;
  const { data } = await createServiceClient()
    .from('tour_assemblies')
    .select('cf_stream_uid,status,created_at')
    .eq('id', assemblyId)
    .maybeSingle();
  if (!data?.cf_stream_uid || data.status !== 'ready') return null;
  return {
    url: streamManifestUrl(data.cf_stream_uid),
    poster: streamPosterUrl(data.cf_stream_uid),
    cutAt: data.created_at,
  };
}

function videoThumb(uid: string): string {
  return `https://videodelivery.net/${uid}/thumbnails/thumbnail.jpg?time=1s&height=480`;
}

async function loadMedia(filmIds: readonly string[]): Promise<MediaRow[]> {
  if (filmIds.length === 0) return [];
  const { data } = await createServiceClient()
    .from('agent_film_media')
    .select(MEDIA_COLUMNS)
    .in('film_id', [...filmIds])
    .order('created_at', { ascending: true });
  return (data as MediaRow[] | null) ?? [];
}

async function loadCommunities(ids: readonly string[]) {
  if (ids.length === 0) return new Map<string, MatchedPlace>();
  const { data } = await createServiceClient()
    .from('communities')
    .select('id,slug,name,city,state')
    .in('id', [...ids]);
  return new Map(((data as MatchedPlace[] | null) ?? []).map((c) => [c.id, c]));
}

/** The agent's films, newest first, as the You tab lists them. */
/**
 * The agent's films, newest first, as the You tab lists them. `everyone`
 * (the super admin, phase475) lists every agent's, each not their own
 * carrying `agentName`.
 */
export async function listFilms(agentId: string, everyone = false): Promise<FilmListItem[]> {
  const query = createServiceClient()
    .from('agent_films')
    .select(FILM_COLUMNS)
    .order('created_at', { ascending: false });
  const { data } = await (everyone ? query : query.eq('agent_id', agentId));
  const films = (data as FilmRow[] | null) ?? [];
  const others = [...new Set(films.map((f) => f.agent_id).filter((id) => id !== agentId))];
  const { data: names } = others.length
    ? await createServiceClient().from('agents').select('id,name').in('id', others)
    : { data: [] as { id: string; name: string }[] };
  const nameOf = new Map((names ?? []).map((a) => [a.id, a.name]));
  const [media, places, posters] = await Promise.all([
    loadMedia(films.map((f) => f.id)),
    loadCommunities(films.map((f) => f.community_id)),
    filmPosters(films),
  ]);
  // One cover per film: its cut's poster, else its first photo, else its
  // first video's frame.
  const firstPhoto = new Map<string, string>();
  const firstVideo = new Map<string, string>();
  for (const m of media) {
    if (m.status === 'uploading' || m.status === 'not_used') continue;
    if (posters.has(m.film_id)) continue;
    if (m.storage_path && !firstPhoto.has(m.film_id)) firstPhoto.set(m.film_id, m.storage_path);
    if (m.cf_video_id && !firstVideo.has(m.film_id)) firstVideo.set(m.film_id, m.cf_video_id);
  }
  const urls = await signedUrls([...firstPhoto.values()]);

  return films.flatMap((f) => {
    const c = places.get(f.community_id);
    if (!c) return [];
    const own = media.filter((m) => m.film_id === f.id);
    const photo = firstPhoto.get(f.id);
    const video = firstVideo.get(f.id);
    return [
      {
        id: f.id,
        community: c,
        status: f.status as FilmStatus,
        line: filmLine(
          f.status as FilmStatus,
          summarise(own),
          c.name,
          f.rejection_reason,
          f.active,
        ),
        items: summarise(own).usable,
        ...(f.agent_id !== agentId ? { agentName: nameOf.get(f.agent_id) ?? 'Another agent' } : {}),
        coverUrl:
          posters.get(f.id) ??
          (photo ? (urls.get(photo) ?? null) : video ? videoThumb(video) : null),
      },
    ];
  });
}

/** One film with its material, or null when it is not this agent's. */
export async function filmDetail(agentId: string, filmId: string) {
  const { data } = await createServiceClient()
    .from('agent_films')
    .select(FILM_COLUMNS)
    .eq('id', filmId)
    .eq('agent_id', agentId)
    .maybeSingle();
  const film = data as FilmRow | null;
  if (!film) return null;
  const [media, places] = await Promise.all([
    loadMedia([film.id]),
    loadCommunities([film.community_id]),
  ]);
  const c = places.get(film.community_id);
  if (!c) return null;
  const shown = media.filter((m) => m.status !== 'uploading');
  const paths = shown.flatMap((m) => (m.storage_path ? [m.storage_path] : []));
  const [urls, fullUrls] = await Promise.all([signedUrls(paths), signedUrls(paths, 'full')]);
  const summary = summarise(media);
  const status = film.status as FilmStatus;
  const [cut, voices] = await Promise.all([
    filmVideo(film.assembly_id),
    voiceCuts(film.id, film.portrait),
  ]);
  return {
    id: film.id,
    community: c,
    status,
    /** The finished Spotlight, when Percho has made one. */
    film: cut ? { url: cut.url, poster: cut.poster } : null,
    /** Each voice's cut: ready to switch to, being made, or never asked for (phase472). */
    voices,
    /** A new version: photos newer than the cut, and whether one is asked for. */
    remake: remakeState(cut?.cutAt ?? null, media, film.remake_requested_at),
    options: {
      showName: film.show_name,
      narration: film.narration as 'percho' | 'agent',
      portrait: film.portrait,
      /** False: this agent cannot switch the portrait on (phase505). */
      portraitAllowed: await portraitAllowed(film.agent_id),
    },
    /** The Spotlight's agent — the caller, or another agent for the super admin. */
    owner: await ownerCard(film.agent_id),
    line: filmLine(status, summary, c.name, film.rejection_reason, film.active),
    /** Off: the agent switched it off; its cuts play nowhere (phase451). */
    active: film.active,
    /** Null when the agent may ask for the film now. */
    missing: status === 'draft' ? missing(summary, c.name) : null,
    media: shown.map((m) => ({
      id: m.id,
      kind: m.kind as 'photo' | 'video',
      status: m.status as 'uploaded' | 'ready' | 'not_used',
      reason: m.reason,
      inCommunity: m.in_community,
      durationS: m.duration_s,
      url: m.storage_path
        ? (urls.get(m.storage_path) ?? null)
        : m.cf_video_id
          ? videoThumb(m.cf_video_id)
          : null,
      /** What a tap opens: the photo at screen size, or the video's stream. */
      fullUrl: m.storage_path
        ? (fullUrls.get(m.storage_path) ?? null)
        : m.cf_video_id
          ? streamManifestUrl(m.cf_video_id)
          : null,
    })),
  };
}

type CutState = 'ready' | 'making' | null;

/** The card of a Spotlight's agent, as its page shows it. */
/**
 * Whether an agent may switch on the talking portrait (phase505, owner:
 * 「live portrait很贵 暂时不能让所有人用」) — each cut with it is a paid HeyGen
 * call. `agents.portrait_enabled`, set by hand.
 */
export async function portraitAllowed(agentId: string): Promise<boolean> {
  const { data } = await createServiceClient()
    .from('agents')
    .select('portrait_enabled')
    .eq('id', agentId)
    .maybeSingle();
  return data?.portrait_enabled === true;
}

/**
 * Whether a film this agent shares as a file ends on their own card
 * (`agents.video_share_enabled`) — the paid part, set by hand until billing
 * is live. The file itself is every agent's since phase624; phase592 had kept
 * it to this switch. Read apart from `AGENT_COLUMNS`.
 */
export async function shareCardEnabled(agentId: string): Promise<boolean> {
  const { data } = await createServiceClient()
    .from('agents')
    .select('video_share_enabled')
    .eq('id', agentId)
    .maybeSingle();
  return data?.video_share_enabled === true;
}

export type SharedFilm = {
  uid: string;
  /** The agent's own Spotlight, rather than Percho's film of the place. */
  own: boolean;
  place: string;
  sub: string | null;
  /** Seconds of the film's own closing card (`endCardTrim`). */
  trimS: number;
};

/**
 * The film a share link plays for this agent — the same choice as
 * `/watch/c/<slug>?agent=` and `/watch/city/<slug>`: the agent's own live
 * Spotlight of the community, else the community's film; a city's newest
 * finished film — with what its share cut is drawn from. Null when there is
 * no such place or no film.
 */
export async function sharedFilm(
  agentId: string,
  target: { kind: 'community' | 'city'; slug: string },
): Promise<SharedFilm | null> {
  const db = createUncachedServiceClient();
  if (target.kind === 'city') {
    const { data: city } = await db
      .from('cities')
      .select('id,name,state')
      .eq('slug', target.slug)
      .eq('status', 'active')
      .maybeSingle();
    if (!city) return null;
    const { data: cut } = await db
      .from('city_tour_assemblies')
      .select('cf_stream_uid,ordered_clips')
      .eq('city_id', city.id)
      .eq('status', 'ready')
      .not('cf_stream_uid', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!cut?.cf_stream_uid) return null;
    return {
      uid: cut.cf_stream_uid,
      own: false,
      place: `${city.name}, ${city.state}`,
      sub: null,
      trimS: endCardTrim(cut.ordered_clips),
    };
  }
  const { data: community } = await db
    .from('communities')
    .select('id,name,city,state')
    .eq('slug', target.slug)
    .eq('status', 'active')
    .maybeSingle();
  if (!community) return null;
  const place = {
    place: community.name,
    sub: community.city ? `${community.city}, ${community.state}` : null,
  };
  const { data: own } = await db
    .from('agent_films')
    .select('assembly_id')
    .eq('agent_id', agentId)
    .eq('community_id', community.id)
    .eq('status', 'live')
    .eq('active', true)
    .maybeSingle();
  if (own?.assembly_id) {
    const { data: cut } = await db
      .from('tour_assemblies')
      .select('cf_stream_uid,ordered_clips')
      .eq('id', own.assembly_id)
      .eq('status', 'ready')
      .maybeSingle();
    if (cut?.cf_stream_uid)
      return {
        uid: cut.cf_stream_uid,
        own: true,
        ...place,
        trimS: endCardTrim(cut.ordered_clips),
      };
  }
  const uid = (await fetchVerticalVideos(db, { communityIds: [community.id] })).byCommunity.get(
    community.id,
  );
  if (!uid) return null;
  const { data: cut } = await db
    .from('tour_assemblies')
    .select('ordered_clips, cf_stream_uid')
    .or(`cf_stream_uid.eq.${uid},body_stream_uid.eq.${uid}`)
    .limit(1)
    .maybeSingle();
  // The film without its card (phase812) has nothing of its own to take off.
  const whole = cut?.cf_stream_uid === uid;
  return { uid, own: false, ...place, trimS: whole ? endCardTrim(cut?.ordered_clips) : 0 };
}

/**
 * A film's share cut (phase598) — the file with Percho's mark and the closing
 * card; `agentId` when the card names that agent (phase624), null for the
 * cut everyone shares. Asks for one when there is none, when it was drawn
 * from other details (a new design, phone, photo), or when the last try
 * failed a while ago. `later` when there is nothing to wait for — the film
 * without its mark is never handed over.
 */
export async function shareCut(
  filmUid: string,
  agentId: string | null,
  details: CutDetails,
): Promise<{ url: string | null; percent: number } | 'later'> {
  const db = createUncachedServiceClient();
  const key = cutKey(details);
  const mine = db
    .from('share_cuts')
    .select('id,status,url,card,requested_at')
    .eq('film_uid', filmUid);
  const { data: row, error } = await (agentId
    ? mine.eq('agent_id', agentId)
    : mine.is('agent_id', null)
  ).maybeSingle();
  if (error) {
    console.error('[share-cut] unreadable', error.message);
    return 'later';
  }
  const asked = {
    status: 'requested',
    card: key,
    details,
    url: null,
    error: null,
    requested_at: new Date().toISOString(),
    ready_at: null,
  };
  if (!row) {
    // Two taps at once: the second insert meets the unique pair and waits on the first's row.
    await db.from('share_cuts').insert({ film_uid: filmUid, agent_id: agentId, ...asked });
    return { url: null, percent: 1 };
  }
  const age = (Date.now() - new Date(row.requested_at).getTime()) / 1000;
  if (row.card !== key || (row.status === 'failed' && age > RETRY_AFTER_S)) {
    const { error: failed } = await db.from('share_cuts').update(asked).eq('id', row.id);
    return failed ? 'later' : { url: null, percent: 1 };
  }
  const answer = cutAnswer(row as CutRow, new Date());
  if (answer.kind === 'ready') return { url: answer.url, percent: 100 };
  if (answer.kind === 'wait') return { url: null, percent: answer.percent };
  return 'later';
}

async function ownerCard(agentId: string) {
  const { data } = await createServiceClient()
    .from('agents')
    .select(AGENT_COLUMNS)
    .eq('id', agentId)
    .maybeSingle();
  return data ? agentCard(data as AgentRow) : null;
}

/**
 * Whether a Spotlight has a cut in each voice — with its portrait setting as
 * it stands — ready, being made, or none.
 */
async function voiceCuts(
  filmId: string,
  portrait: boolean,
): Promise<{ percho: CutState; agent: CutState }> {
  const { data } = await createServiceClient()
    .from('tour_assemblies')
    .select('status, narration_voice, portrait')
    .eq('agent_film_id', filmId);
  const state = (voice: 'percho' | 'agent'): CutState => {
    const rows = (data ?? []).filter(
      (c) => (c.narration_voice ?? 'percho') === voice && c.portrait === portrait,
    );
    if (rows.some((c) => c.status === 'ready')) return 'ready';
    if (rows.some((c) => c.status === 'pending' || c.status === 'processing')) return 'making';
    return null;
  };
  return { percho: state('percho'), agent: state('agent') };
}

/**
 * Point a Spotlight at its cut as it is set — its voice (or `voice`) and
 * whether it carries the talking portrait — or queue one (phase471, phase475;
 * owner: 「应该保持两个版本 随时切换」). The newest ready cut so set becomes the
 * one its page, share link and feed card play. With none ready and none on
 * the way, the cut is queued from the run its current cut came from —
 * assembling only, no clip is rendered — and the worker points the Spotlight
 * at it when it is done, if the Spotlight is still set that way. `fresh`
 * skips the ready cuts — a re-recorded voice makes the old ones stale; they
 * keep playing until the new cut replaces them. Returns what happened.
 */
export async function useVoiceCut(
  filmId: string,
  voice?: 'percho' | 'agent',
  fresh = false,
): Promise<'playing' | 'queued' | 'none'> {
  const db = createServiceClient();
  const [{ data: film }, { data: cuts }] = await Promise.all([
    db.from('agent_films').select('narration, portrait').eq('id', filmId).maybeSingle(),
    db
      .from('tour_assemblies')
      .select('id, status, narration_voice, portrait, run_id, created_at')
      .eq('agent_film_id', filmId)
      .order('created_at', { ascending: false }),
  ]);
  const want = voice ?? ((film?.narration ?? 'percho') as 'percho' | 'agent');
  const portrait = film?.portrait ?? false;
  const rows = cuts ?? [];
  // A cut from before phase471 names no voice; those were all Percho's but
  // one, which the backfill named.
  const matching = rows.filter(
    (c) => (c.narration_voice ?? 'percho') === want && c.portrait === portrait,
  );
  const ready = fresh ? undefined : matching.find((c) => c.status === 'ready');
  if (ready) {
    await db.from('agent_films').update({ assembly_id: ready.id }).eq('id', filmId);
    return 'playing';
  }
  if (matching.some((c) => c.status === 'pending' || c.status === 'processing')) return 'queued';
  const runId = rows.find((c) => c.status === 'ready')?.run_id;
  if (!runId) return 'none';
  const run = await getRun(db, runId, COMMUNITY_TOUR);
  if (!run) return 'none';
  const r = await runAssemble(db, run, undefined, undefined, true, filmId, [want]);
  return 'error' in r ? 'none' : 'queued';
}
