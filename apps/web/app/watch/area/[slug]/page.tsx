/**
 * /watch/area/[slug] — a shared metro area: its film, then the app
 * (phase1466), as `/watch/city/[slug]` is for a city (see `WatchFilm`).
 *
 * Only for an area on show: `fetchAreaDetail` reads active areas alone, and
 * the page of any other is not found. The site has no fuller page for an area
 * — its page is in the app — so an Android phone is offered the app's own
 * button and no "full page".
 *
 * The app opens this link itself (`/watch/*` is in the association file,
 * `lib/share/app-links.ts`) on the area's card: `/feed?shared=area:<slug>`.
 *
 * `?agent=<slug>`: the agent who shared it — their card under the film, as on
 * a city's.
 */
import { linkAgent, sharingAgent } from '@/lib/agent-films/server';
import { fetchAreaDetail } from '@/lib/cities/area-detail';
import { sharedPageMetadata, siteOrigin, watchCta } from '@/lib/share/app-links';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WatchFilm } from '../../_components/WatchFilm';

type PageParams = { slug: string };
type PageSearch = { agent?: string | string[] };

const getArea = cache((slug: string) => fetchAreaDetail(slug, { basic: true }));

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const area = await getArea(slug);
  if (!area) return { title: 'Area not found' };
  return sharedPageMetadata({
    title: area.name,
    // The card's own figures, as the card says them: "$403K median price · 32 min avg commute".
    description: area.figures.map((f) => `${f.value} ${f.label}`).join(' · ') || area.name,
    path: `/watch/area/${area.slug}`,
    image: area.posterUrl ?? null,
    origin: siteOrigin(),
  });
}

export default async function WatchAreaPage({
  params,
  searchParams,
}: {
  params: Promise<PageParams>;
  searchParams: Promise<PageSearch>;
}) {
  const { slug } = await params;
  const area = await getArea(slug);
  if (!area) notFound();
  const named = (await searchParams).agent;
  const sharer = await sharingAgent(Array.isArray(named) ? named[0] : named);
  const agent = sharer ? linkAgent(sharer, 'Shared by') : undefined;

  return (
    <WatchFilm
      name={area.name}
      line={null}
      film={area.videoUrl ? { url: area.videoUrl, poster: area.posterUrl ?? null } : null}
      // An area's film has figures burned in, as a city's has.
      {...(area.videoUrl ? { figures: true } : { photo: area.posterUrl ?? null })}
      cta={watchCta({
        userAgent: (await headers()).get('user-agent'),
        agent: Array.isArray(named) ? named[0] : named,
      })}
      {...(agent ? { agent } : {})}
    />
  );
}
