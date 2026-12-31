/**
 * /watch/home/[id] — a shared home: its photographs (phase1610; its film until
 * then), then the app (phase404.12). The same page a shared neighbourhood or
 * city opens (`WatchFilm`, phase336), for the home card's share button.
 *
 * Owner, 2026-11-27: 「加房子分享」. The only homes there are to share are the
 * FMLS test listings a development build of the app shows, so this page is
 * reachable by its link alone: it is not indexed, nothing on the site links
 * to it, and the site's own listing pages stay switched off
 * (`lib/listings/listings-on-web.ts`).
 *
 * It is a listing detail view all the same, so it carries what FMLS requires
 * of one (`@percho/shared/fmls`): the FMLS number, the listing brokerage, and
 * the detail disclosure. A test listing that is not for sale says so, in the
 * words its import wrote (`scripts/admin/import-bridge-listings.ts`).
 */
import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsListingTag } from '@/app/_components/FmlsListingTag';
import { fetchListingDetail } from '@/lib/listings/detail';
import { sharedPageMetadata, siteOrigin, watchCta } from '@/lib/share/app-links';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { WatchFilm } from '../../_components/WatchFilm';

type PageParams = { id: string };

const getHome = cache(fetchListingDetail);

const usd = (price: number | undefined) =>
  price === undefined ? null : `$${price.toLocaleString('en-US')}`;

function specs(home: { beds?: number; baths?: number; sqft?: number }): string {
  return [
    home.beds !== undefined ? `${home.beds} bd` : null,
    home.baths !== undefined ? `${home.baths} ba` : null,
    home.sqft !== undefined ? `${home.sqft.toLocaleString('en-US')} sqft` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export async function generateMetadata({
  params,
}: {
  params: Promise<PageParams>;
}): Promise<Metadata> {
  const { id } = await params;
  const home = await getHome(id);
  if (!home) return { title: 'Home not found' };
  return {
    ...sharedPageMetadata({
      title: [usd(home.price), `${home.city}, ${home.state}`].filter(Boolean).join(' · '),
      description: specs(home) || home.address,
      path: `/watch/home/${home.id}`,
      image: home.photos[0]?.url ?? home.video?.posterUrl ?? null,
      origin: siteOrigin(),
    }),
    robots: { index: false, follow: false },
  };
}

export default async function WatchHomePage({ params }: { params: Promise<PageParams> }) {
  const { id } = await params;
  const home = await getHome(id);
  if (!home) notFound();

  // "FMLS test listing — status Expired, not for sale." — said where it applies.
  const notice = home.description?.find((p) => p.startsWith('FMLS test listing'));
  const courtesy = [home.listOfficeName, home.listAgentName].filter(Boolean).join(' · ');
  return (
    <WatchFilm
      name={usd(home.price) ?? home.address}
      line={[specs(home), home.price !== undefined ? home.address : null]
        .filter(Boolean)
        .join(' · ')}
      // Its photographs even where an old film exists, as its card in the app (phase537).
      film={
        home.video && home.photos.length === 0
          ? { url: home.video.url, poster: home.video.posterUrl }
          : null
      }
      photos={home.photos}
      // FMLS asks for its logo twice: with the listing, and in the disclosure
      // (VOW rule 12.3(i)). One is with the price, the other at the page's end,
      // not one above the other (owner, 2026-12-31: 「底下的fmls logo有两个重复」).
      tag={
        home.mlsNumber ? (
          <FmlsListingTag
            mlsNumber={home.mlsNumber}
            updatedAt={home.fmlsUpdatedAt}
            status={home.fmlsStatus}
          />
        ) : null
      }
      cta={watchCta({
        userAgent: (await headers()).get('user-agent'),
        fullPath: home.shareUrl ? new URL(home.shareUrl).pathname : undefined,
      })}
      footnote={
        <div className="space-y-1.5 text-[11px] text-white/70 leading-[1.5]">
          {notice ? <p className="font-medium text-white/90">{notice}</p> : null}
          {courtesy ? <p>Listing courtesy of {courtesy}</p> : null}
          {home.mlsNumber ? (
            <FmlsDisclosure variant="detail" className="!text-white/60 !leading-[1.45]" />
          ) : null}
        </div>
      }
    />
  );
}
