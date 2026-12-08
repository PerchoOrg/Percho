import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsListingTag } from '@/app/_components/FmlsListingTag';
import { fetchListingDetail } from '@/lib/listings/detail';
import { loadListingFeedBySource } from '@/lib/listings/feed-load';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AppLink, AppNote } from '../../../_components/AppLink';

/**
 * `/v/fmls/<FMLS id>` — one home for sale, on the site (phase815), in place of
 * the older web product's swipe view. What a home on a neighborhood's page
 * opens: its photographs, price and size, who lists it, and the FMLS number,
 * update date, status and detail disclosure the IDX rules ask for beside it
 * (the same set the shared-home page `/watch/home/<id>` carries).
 */
const SOURCE = 'fmls_bridge';

const getHome = cache(async (sourceId: string) => {
  const found = await loadListingFeedBySource(SOURCE, sourceId);
  return found ? fetchListingDetail(found.listing.id) : null;
});

type Params = { params: Promise<{ sourceId: string }> };

const usd = (price: number | undefined) =>
  price === undefined ? null : `$${price.toLocaleString('en-US')}`;

const courtesyOf = (home: { listOfficeName?: string; listAgentName?: string }) =>
  [home.listOfficeName, home.listAgentName].filter(Boolean).join(' · ');

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { sourceId } = await params;
  const home = await getHome(sourceId);
  if (!home) return { title: 'Home not found' };
  const title = `${home.address} · ${home.city}, ${home.state}`;
  const courtesy = courtesyOf(home);
  const description = [usd(home.price), courtesy ? `Listing courtesy of ${courtesy}` : null]
    .filter(Boolean)
    .join(' — ');
  const image = home.photos[0]?.url;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: `/v/fmls/${sourceId}`,
      type: 'website',
      siteName: 'Percho',
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function HomePage({ params }: Params) {
  const { sourceId } = await params;
  const home = await getHome(sourceId);
  if (!home) notFound();

  const notice = home.description?.find((p) => p.startsWith('FMLS test listing'));
  const text = (home.description ?? []).filter((p) => p !== notice);
  const courtesy = courtesyOf(home);
  const figures = [
    home.beds !== undefined ? { value: String(home.beds), label: 'beds' } : null,
    home.baths !== undefined ? { value: String(home.baths), label: 'baths' } : null,
    home.sqft !== undefined ? { value: home.sqft.toLocaleString('en-US'), label: 'sq ft' } : null,
    home.yearBuilt !== undefined ? { value: String(home.yearBuilt), label: 'built' } : null,
  ].filter((f) => f !== null);

  return (
    <>
      <section className="band">
        <div className="wrap">
          <p className="crumb">
            Home for sale · {home.city}, {home.state}
          </p>
          <h1 className="pro">{usd(home.price) ?? home.address}</h1>
          <p className="lede">
            {[home.address, home.city, home.state].filter(Boolean).join(', ')}
            {home.zip ? ` ${home.zip}` : ''}
          </p>
          {figures.length > 0 ? (
            <div className="figs">
              {figures.map((f) => (
                <div key={f.label}>
                  <b>{f.value}</b>
                  <span>{f.label}</span>
                </div>
              ))}
            </div>
          ) : null}
          <div className="fmls">
            {notice ? <p className="note">{notice}</p> : null}
            <p className="note">
              <FmlsListingTag
                mlsNumber={home.mlsNumber}
                updatedAt={home.fmlsUpdatedAt}
                status={home.fmlsStatus}
              />
              {courtesy ? <span>Listing courtesy of {courtesy}</span> : null}
            </p>
          </div>
          {home.photos.length > 0 ? (
            <div className="pgrid">
              {home.photos.map((photo) => (
                <figure key={photo.id}>
                  <img loading="lazy" src={photo.url} alt="" />
                </figure>
              ))}
            </div>
          ) : null}
          {text.length > 0 ? (
            <div className="prose">
              {text.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          ) : null}
          {home.mlsNumber ? <FmlsDisclosure variant="detail" className="fmls" /> : null}
        </div>
      </section>

      <section className="end grey">
        <div className="wrap">
          <h2>See the neighborhood before the house.</h2>
          <AppLink source="page-home" className="btn">
            Get the iPhone app
          </AppLink>
          <AppNote />
        </div>
      </section>
    </>
  );
}
