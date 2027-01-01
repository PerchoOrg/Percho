import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsListingTag } from '@/app/_components/FmlsListingTag';
import { adminsOnly } from '@/lib/auth/admins-only';
import { thumbnailUrl } from '@/lib/cloudflare/stream';
import { fetchCommunityDetail } from '@/lib/communities/detail';
import type { BrowseCard } from '@/lib/feed/browse-card';
import { fetchBrowseCardsByCommunitySlug } from '@/lib/feed/browse-cards';
import { linkForCard } from '@/lib/feed/link-for-card';
import { LISTINGS_ON_WEB } from '@/lib/listings/listings-on-web';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { communityShareLine } from '@/lib/share/community-line';
import { placeCards } from '@/lib/site/place-cards';
import { createClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AppLink, AppNote } from '../../_components/AppLink';
import { AppQr } from '../../_components/AppQr';
import { FactsCard } from '../../_components/FactsCard';
import { TourFrame } from '../../_components/TourFrame';

/**
 * `/c/<slug>` — a neighborhood's page on the site (phase815), in place of the
 * older web product's. Kept for admins since phase1632, until the owner has
 * decided what it is for (2026-12-31: 「这个完整的社区的网页页面也是有用的 但是
 * 我没想好怎么用 … 先不要被 public access」): anyone else is sent to the place's
 * shared film. An iPhone with the app goes to the app, as before.
 *
 * It draws what the app's own page reads (`fetchCommunityDetail`) — the tour,
 * the figures over it, the Facts under their three heads and the app's
 * sections after them (phase1628, `placeCards`), the tour's photographs with
 * their credits — and the homes for sale with FMLS's disclosures. It draws no figure about the people who live there:
 * the old page printed residents' average income and age, and those are gone
 * with it.
 */
const getDetail = cache((slug: string) => fetchCommunityDetail(slug));

/** The place's shared film, for whoever may not see this page. */
const film = (slug: string) => `/watch/c/${encodeURIComponent(slug)}`;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  await adminsOnly(film(slug));
  const place = await getDetail(slug);
  if (!place) return { title: 'Neighborhood not found' };
  return sharedPageMetadata({
    title: `${place.name} · ${place.city}, ${place.state}`,
    description: communityShareLine({
      name: place.name,
      where: `${place.city}, ${place.state}`,
      facts: place.profile?.facts,
      hasFilm: true,
    }),
    path: `/c/${place.slug}`,
    image: place.heroUrl ?? null,
    origin: siteOrigin(),
  });
}

const PHOTOS_SHOWN = 12;
const LINKS_SHOWN = 8;

export default async function NeighborhoodPage({ params }: Params) {
  const { slug } = await params;
  await adminsOnly(film(slug));
  const place = await getDetail(slug);
  if (!place) notFound();

  const [homes, cityHref] = await Promise.all([
    LISTINGS_ON_WEB ? fetchBrowseCardsByCommunitySlug(place.slug) : Promise.resolve([]),
    cityPage(place.city, place.state),
  ]);
  const profile = place.profile;
  const videoUrl = place.bodyVideoUrl ?? place.videoUrl;
  const figures = place.glance?.named ?? place.glance?.cells ?? [];
  const cards = profile ? placeCards(profile) : [];
  const photos = (place.photos ?? []).slice(0, PHOTOS_SHOWN);

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="crumb">
              Neighborhood in {cityHref ? <Link href={cityHref}>{place.city}</Link> : place.city},{' '}
              {place.state}
            </p>
            <h1 className="pro">{place.name}</h1>
            {figures.length > 0 ? (
              <div className="figs">
                {figures.map((cell) => (
                  <div key={cell.label}>
                    <b>{cell.value}</b>
                    <span>{cell.label}</span>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="cta">
              <AppLink source="page-c" className="btn">
                See it all in the Percho app
              </AppLink>
            </div>
            <AppNote />
          </div>
          {videoUrl ? (
            <TourFrame
              tour={{
                name: place.name,
                place: `${place.city}, ${place.state}`,
                videoUrl,
                posterUrl: place.heroUrl ?? '',
              }}
              live
            />
          ) : null}
        </div>
      </section>

      {profile && (profile.facts || cards.length > 0) ? (
        <section className="band grey">
          <div className="wrap">
            <h2>The facts</h2>
            <div className="cards">
              {profile.facts ? <FactsCard facts={profile.facts} /> : null}
              {cards.map((card) => (
                <div className="card" key={card.name}>
                  <span className="n">{card.name}</span>
                  <h3>{card.title}</h3>
                  <dl className="rows">
                    {card.rows.map((row) => (
                      <div key={row.label}>
                        <dt>
                          {row.label}
                          {row.under ? <small>{row.under}</small> : null}
                        </dt>
                        <dd>
                          {row.figure ? <b>{row.figure}</b> : null}
                          {row.note}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {card.fine ? <p className="fine">{card.fine}</p> : null}
                </div>
              ))}
            </div>
            {profile.sources.length > 0 ? (
              <details className="credits">
                <summary>Sources</summary>
                <p>
                  {profile.sources.map((s) => s.name).join(' · ')}. As of {profile.asOf}.
                </p>
              </details>
            ) : null}
          </div>
        </section>
      ) : null}

      {photos.length > 0 ? (
        <section className="band">
          <div className="wrap">
            <h2>In the tour</h2>
            <div className="pgrid">
              {photos.map((photo) => (
                <figure key={photo.id}>
                  <img loading="lazy" src={photo.thumbUrl ?? photo.url} alt={photo.name ?? ''} />
                  {photo.name ? (
                    <figcaption>
                      {photo.name}
                      {photo.distance ? <span> · {photo.distance}</span> : null}
                    </figcaption>
                  ) : null}
                </figure>
              ))}
            </div>
            {place.photoCredits && place.photoCredits.length > 0 ? (
              <p className="credits">
                Tour photos by {creditLine(place.photoCredits)}, via Google Maps.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {homes.length > 0 ? (
        <section className="band grey" id="homes">
          <div className="wrap">
            <h2>Homes for sale in {place.name}</h2>
            <div className="homes">
              {homes.map((card) => (
                <HomeTile key={card.listing.id} card={card} />
              ))}
            </div>
            <FmlsDisclosure variant="results" className="fmls" />
          </div>
        </section>
      ) : null}

      {profile?.links && profile.links.length > 0 ? (
        <section className="band">
          <div className="wrap">
            <h2>Its own sites</h2>
            <p className="linklist">
              {profile.links.slice(0, LINKS_SHOWN).map((link) => (
                <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                  {link.label}
                </a>
              ))}
            </p>
          </div>
        </section>
      ) : null}

      <section className="end grey">
        <div className="wrap">
          <h2>See all of {place.name} in the app.</h2>
          <AppLink source="page-c-end" className="btn">
            Get the iPhone app
          </AppLink>
          <AppNote />
          <AppQr />
        </div>
      </section>
    </>
  );
}

/** One home for sale, with what FMLS asks to see beside it: its number, when it was updated, its status. */
function HomeTile({ card }: { card: BrowseCard }) {
  const l = card.listing;
  const cover =
    card.gridCoverUrl ??
    (card.mediaKind === 'video' ? thumbnailUrl(card.hero.cfVideoId) : card.heroPhotoUrl);
  const specs = [
    l.beds != null ? `${l.beds} bd` : null,
    l.baths != null ? `${l.baths} ba` : null,
    l.sqft != null ? `${l.sqft.toLocaleString('en-US')} sqft` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link className="home" href={linkForCard(card)}>
      {cover ? <img className="ph" loading="lazy" src={cover} alt="" /> : null}
      <span className="price">
        {l.price != null ? `$${Math.round(l.price).toLocaleString('en-US')}` : 'Price on request'}
      </span>
      {specs ? <span className="spec">{specs}</span> : null}
      <span className="addr">{[l.address, l.city, l.state].filter(Boolean).join(', ')}</span>
      <FmlsListingTag
        mlsNumber={l.mlsNumber}
        updatedAt={l.fmlsUpdatedAt}
        status={l.fmlsStatus}
        className="tag"
      />
    </Link>
  );
}

/** Photographers' names as one line; some arrive with a full stop of their own. */
function creditLine(names: readonly string[]): string {
  return names.map((n) => n.replace(/\.$/, '')).join(', ');
}

/** The page of the city this neighborhood is in, when the city has one. */
async function cityPage(city: string, state: string): Promise<string | null> {
  if (!city) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from('cities')
    .select('slug')
    .ilike('name', city.trim())
    .eq('state', state)
    .eq('status', 'active')
    .not('profile', 'is', null)
    .limit(1)
    .maybeSingle();
  return data ? `/city/${data.slug}` : null;
}
