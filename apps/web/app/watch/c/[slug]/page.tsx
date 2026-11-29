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
 * card says whose Spotlight it is. Any other value is ignored.
 */
import { fetchAiTourVideoByCommunity } from '@/lib/feed/ai-tour-videos';
import {
  fetchVerticalVideos,
  streamManifestUrl,
  streamPosterUrl,
} from '@/lib/feed/vertical-videos';
import { APP_STORE_URL, sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { createClient, createUncachedServiceClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WatchFilm } from '../../_components/WatchFilm';

type PageParams = { slug: string };
type PageSearch = { agent?: string | string[] };

/** A live Spotlight of this community by the agent named in the link, or null. */
const getSpotlight = cache(async (communityId: string, agentSlug: string | undefined) => {
  if (!agentSlug || !/^[a-z0-9-]{1,64}$/.test(agentSlug)) return null;
  const db = createUncachedServiceClient();
  const { data: agent } = await db
    .from('agents')
    .select('id,name,brokerage,phone,email,headshot_url')
    .eq('slug', agentSlug)
    .maybeSingle();
  if (!agent) return null;
  const { data: film } = await db
    .from('agent_films')
    .select('assembly_id')
    .eq('agent_id', agent.id)
    .eq('community_id', communityId)
    .eq('status', 'live')
    .maybeSingle();
  if (!film?.assembly_id) return null;
  const { data: cut } = await db
    .from('tour_assemblies')
    .select('cf_stream_uid')
    .eq('id', film.assembly_id)
    .eq('status', 'ready')
    .maybeSingle();
  return {
    agent: {
      name: agent.name,
      brokerage: agent.brokerage,
      phone: agent.phone,
      email: agent.email,
      photoUrl: agent.headshot_url,
    },
    filmUid: cut?.cf_stream_uid ?? null,
  };
});

const agentParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The community and its film's stream uid — read once for metadata and page. */
const getCommunity = cache(async (slug: string) => {
  const supabase = await createClient();
  const { data: community } = await supabase
    .from('communities')
    .select('id, name, slug, city, state, description, status')
    .eq('slug', slug)
    .maybeSingle();
  if (!community || community.status !== 'active') return null;
  const films = await fetchVerticalVideos(createUncachedServiceClient());
  return { community, filmUid: films.byCommunity.get(community.id) };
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
  const spotlight = await getSpotlight(community.id, agentParam((await searchParams).agent));
  const filmUid = spotlight?.filmUid ?? hit.filmUid;
  const where = community.city ? `${community.city}, ${community.state}` : community.state;
  return sharedPageMetadata({
    title: spotlight
      ? `${community.name} — a Neighborhood Spotlight by ${spotlight.agent.name}`
      : `${community.name} · ${where}`,
    description:
      community.description?.trim() || `Watch ${community.name}'s neighborhood film on Percho.`,
    path: `/watch/c/${community.slug}`,
    image: filmUid ? streamPosterUrl(filmUid) : null,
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
  const spotlight = await getSpotlight(community.id, agentParam((await searchParams).agent));
  const filmUid = spotlight?.filmUid ?? hit.filmUid;

  const url = filmUid
    ? streamManifestUrl(filmUid)
    : ((await fetchAiTourVideoByCommunity()).get(community.id) ?? null);
  const where = community.city ? `${community.city}, ${community.state}` : community.state;

  return (
    <WatchFilm
      eyebrow={`Community · ${where}`}
      name={community.name}
      line={null}
      film={url ? { url, poster: filmUid ? streamPosterUrl(filmUid) : null } : null}
      appStoreUrl={APP_STORE_URL}
      {...(spotlight ? { agent: spotlight.agent } : {})}
    />
  );
}
