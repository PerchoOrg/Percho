/**
 * /watch/c/[slug] — a shared community: its film, then the app (phase336; see
 * `WatchFilm`). The full page stays at `/c/<slug>` for the website.
 *
 * The film is the one `/c/<slug>` and the app play: the assembled tour, else
 * the AI tour (`fetchVerticalVideos`, uncached so a re-cut shows — phase312).
 *
 * `?agent=<slug>` (phase439): an agent sharing their Neighborhood Spotlight.
 * When that agent has a live Spotlight of this community, the page plays the
 * cut it names and shows the agent's card under the title — and the link
 * card says whose Spotlight it is.
 *
 * An agent sharing Percho's own film (phase558, owner: 「agent分享平台的视频
 * 没有agent的card … 网页里加一个button」): the app adds the same `?agent=` to
 * every link an agent shares, and the page shows their card under Percho's
 * film. The film and the link card's title stay Percho's — only a Spotlight
 * is "by" its agent. A value that names no agent is ignored.
 *
 * Without it (phase443): when the community's film IS an agent's Spotlight —
 * a community Percho has not filmed — the page credits that agent the same
 * way. The app's share sends no `?agent=`, and a buyer without the app
 * otherwise never saw whose film it was (owner: 「分享的视频 如果没有下载app
 * 就看不到agent 卡片了」). That film is its maker's: another agent sharing it
 * does not put their card under it.
 */
import { linkAgent, sharingAgent, spotlightCredits } from '@/lib/agent-films/server';
import { readStills } from '@/lib/basic-cards/stills';
import {
  fetchVerticalVideos,
  streamManifestUrl,
  streamPosterUrl,
} from '@/lib/feed/vertical-videos';
import { sharedPageMetadata, siteOrigin, watchCta } from '@/lib/share/app-links';
import { createClient, createUncachedServiceClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WatchFilm } from '../../_components/WatchFilm';

type PageParams = { slug: string };
type PageSearch = { agent?: string | string[] };

/**
 * The agent named in the link, and the cut of their live Spotlight of this
 * community when they have one — or null when the link names no agent.
 */
const getSharer = cache(async (communityId: string, agentSlug: string | undefined) => {
  const agent = await sharingAgent(agentSlug);
  if (!agent) return null;
  const db = createUncachedServiceClient();
  const { data: film } = await db
    .from('agent_films')
    .select('assembly_id')
    .eq('agent_id', agent.id)
    .eq('community_id', communityId)
    .eq('status', 'live')
    .eq('active', true)
    .maybeSingle();
  if (!film?.assembly_id) return { agent, filmUid: null };
  const { data: cut } = await db
    .from('tour_assemblies')
    .select('cf_stream_uid')
    .eq('id', film.assembly_id)
    .eq('status', 'ready')
    .maybeSingle();
  return { agent, filmUid: cut?.cf_stream_uid ?? null };
});

const agentParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The community and its film's stream uid — read once for metadata and page. */
const getCommunity = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: community } = await supabase
    .from('communities')
    .select('id, name, slug, city, state, status')
    .eq('slug', slug)
    .maybeSingle();
  if (!community || community.status !== 'active') return null;
  const service = createUncachedServiceClient();
  const films = await fetchVerticalVideos(service, { communityIds: [community.id] });
  const agentFilmId = films.agentFilmByCommunity.get(community.id);
  const credit = agentFilmId ? (await spotlightCredits([agentFilmId])).get(agentFilmId) : undefined;
  const filmUid = films.byCommunity.get(community.id);
  // No film: the first photograph of its card in the app (phase1554).
  const stills = filmUid ? null : await readStills(service, 'community', [community.id]);
  return { community, filmUid, credit, photo: stills?.get(community.id)?.[0]?.url ?? null };
});

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hit = await getCommunity(slug);
  if (!hit) return { title: 'Community not found' };
  const { community } = hit;
  const sharer = await getSharer(community.id, agentParam((await searchParams).agent));
  const filmUid = sharer?.filmUid ?? hit.filmUid;
  const spotlightBy = sharer?.filmUid ? sharer.agent : hit.credit;
  const where = community.city ? `${community.city}, ${community.state}` : community.state;
  return sharedPageMetadata({
    title: spotlightBy
      ? `${community.name} — a Neighborhood Spotlight by ${spotlightBy.name}`
      : `${community.name} · ${where}`,
    // Never `communities.description`: Nextdoor's old text, which says who
    // lives there ("family-friendly", "young families") — what our own Fair
    // Housing page says we do not write (phase1614).
    description: `${filmUid ? 'Watch the tour of' : 'See'} ${community.name} in ${where}, with its schools, home prices and what is nearby.`,
    path: `/watch/c/${community.slug}`,
    image: filmUid ? streamPosterUrl(filmUid) : hit.photo,
    origin: siteOrigin(),
  });
}

export default async function WatchCommunityPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}) {
  const { slug } = await params;
  const hit = await getCommunity(slug);
  if (!hit) notFound();
  const { community } = hit;
  const sharer = await getSharer(community.id, agentParam((await searchParams).agent));
  const filmUid = sharer?.filmUid ?? hit.filmUid;
  // Their own Spotlight, else the film's maker, else whoever shared Percho's film.
  const maker = sharer?.filmUid ? sharer.agent : hit.credit;
  const agent = maker
    ? linkAgent(maker, 'Neighborhood Spotlight by')
    : sharer
      ? linkAgent(sharer.agent, 'Shared by')
      : undefined;

  const url = filmUid ? streamManifestUrl(filmUid) : null;
  return (
    <WatchFilm
      name={community.name}
      line={null}
      where={community.city ? `${community.city}, ${community.state}` : community.state}
      film={url ? { url, poster: filmUid ? streamPosterUrl(filmUid) : null } : null}
      photo={hit.photo}
      cta={watchCta({
        userAgent: (await headers()).get('user-agent'),
        agent: agentParam((await searchParams).agent),
        fullPath: `/c/${community.slug}`,
      })}
      {...(agent ? { agent } : {})}
    />
  );
}
