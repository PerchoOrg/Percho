/**
 * /watch/city/[slug] — a shared city: its film, then the app (phase336; see
 * `WatchFilm`). The full page stays at `/city/<slug>` for the website.
 *
 * `?agent=<slug>` (phase558): the agent who shared it — their card under the
 * film, as on `/watch/c/[slug]`.
 */
import { linkAgent, sharingAgent } from '@/lib/agent-films/server';
import { fetchCityDetail } from '@/lib/cities/detail';
import { sharedPageMetadata, siteOrigin, watchCta } from '@/lib/share/app-links';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WatchFilm } from '../../_components/WatchFilm';

type PageParams = { slug: string };
type PageSearch = { agent?: string | string[] };

const getCity = cache((slug: string) => fetchCityDetail(slug, { basic: true }));

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const city = await getCity(slug);
  if (!city) return { title: 'City not found' };
  return sharedPageMetadata({
    title: `${city.name}, ${city.state}`,
    description: city.tagline,
    path: `/watch/city/${city.slug}`,
    image: city.posterUrl ?? null,
    origin: siteOrigin(),
  });
}

export default async function WatchCityPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}) {
  const { slug } = await params;
  const city = await getCity(slug);
  if (!city) notFound();
  const named = (await searchParams).agent;
  const sharer = await sharingAgent(Array.isArray(named) ? named[0] : named);
  const agent = sharer ? linkAgent(sharer, 'Shared by') : undefined;

  return (
    <WatchFilm
      name={city.name}
      // The film fills the screen (phase705): under it, the name and the button.
      line={null}
      film={city.videoUrl ? { url: city.videoUrl, poster: city.posterUrl ?? null } : null}
      {...(city.videoUrl ? { figures: true } : { photo: city.posterUrl ?? null })}
      cta={watchCta({
        userAgent: (await headers()).get('user-agent'),
        agent: Array.isArray(named) ? named[0] : named,
        fullPath: `/city/${city.slug}`,
      })}
      {...(agent ? { agent } : {})}
    />
  );
}
