import { FmlsDisclosure } from '@/app/_components/FmlsDisclosure';
import { FmlsListingTag } from '@/app/_components/FmlsListingTag';
import { thumbnailUrl } from '@/lib/cloudflare/stream';
import { fetchCommunityDetail } from '@/lib/communities/detail';
import type { BrowseCard } from '@/lib/feed/browse-card';
import { fetchBrowseCardsByCommunitySlug } from '@/lib/feed/browse-cards';
import { linkForCard } from '@/lib/feed/link-for-card';
import { LISTINGS_ON_WEB } from '@/lib/listings/listings-on-web';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { communityShareLine } from '@/lib/share/community-line';
import { createClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AppLink, AppNote } from '../../_components/AppLink';
import { AppQr } from '../../_components/AppQr';
import { TourFrame } from '../../_components/TourFrame';

/**
 * `/c/<slug>` — a neighborhood's page on the site (phase815), in place of the
 * older web product's. It is what the home page's directory, a search engine
 * and an Android phone's shared link open; an iPhone with the app goes to the
 * app instead (`appleAppSiteAssociation`).
 *
 * It draws what the app's own page reads (`fetchCommunityDetail`) — the tour,
 * the three figures, the schools, the nearest hospital and fire station, home
 * prices, the tour's photographs with their credits — and the homes for sale
 * with FMLS's disclosures. It draws no figure about the people who live there:
 * the old page printed residents' average income and age, and those are gone
 * with it.
 */
const getDetail = cache((slug: string) => fetchCommunityDetail(slug));

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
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
  const place = await getDetail(slug);
  if (!place) notFound();

  const [homes, cityHref] = await Promise.all([
    LISTINGS_ON_WEB ? fetchBrowseCardsByCommunitySlug(place.slug) : Promise.resolve([]),
    cityPage(place.city, place.state),
  ]);
  const profile = place.profile;
  const videoUrl = place.bodyVideoUrl ?? place.videoUrl;
  const figures = place.glance?.named ?? place.glance?.cells ?? [];
  const schools = profile?.ranks?.rows.filter((r) => r.group === 'Schools') ?? [];
  const range = profile?.priceRange;
  const homeFacts = profile?.homeFacts;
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
            {profile && profile.verdict.good.length + profile.verdict.watch.length > 0 ? (
              <div className="verdict">
                {profile.verdict.good.length > 0 ? (
                  <div>
                    <h3>In its favor</h3>
                    <ul>
                      {profile.verdict.good.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {profile.verdict.watch.length > 0 ? (
                  <div>
                    <h3>Worth knowing</h3>
                    <ul>
                      {profile.verdict.watch.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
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

      {profile ? (
        <section className="band grey">
          <div className="wrap">
            <h2 className="mid">The facts</h2>
            <div className="cards">
              {schools.length > 0 ? (
                <div className="card">
                  <span className="n">Schools</span>
                  <h3>Where its schools rank in the state</h3>
                  <dl className="rows">
                    {schools.map((row) => (
                      <div key={row.label}>
                        <dt>
                          {row.label}
                          {row.note ? <small>{row.note}</small> : null}
                        </dt>
                        <dd>
                          <b>{row.rank}</b>
                          {row.of}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {profile.ranks?.note ? <p className="fine">{profile.ranks.note}</p> : null}
                </div>
              ) : null}
              {range || homeFacts || profile.estimate ? (
                <div className="card">
                  <span className="n">Homes</span>
                  <h3>What homes here are, and cost</h3>
                  <dl className="rows">
                    {range ? (
                      <div>
                        <dt>
                          {range.basis === 'sold' ? 'Sold for' : 'Asking'}
                          <small>
                            {range.count} {range.basis === 'sold' ? 'sales' : 'homes for sale'}
                          </small>
                        </dt>
                        <dd>
                          <b>
                            {usd(range.lo)}–{usd(range.hi)}
                          </b>
                          typically {usd(range.mid)}
                        </dd>
                      </div>
                    ) : profile.estimate ? (
                      <div>
                        <dt>{profile.estimate.label}</dt>
                        <dd>
                          <b>{profile.estimate.display}</b>
                        </dd>
                      </div>
                    ) : null}
                    {homeFacts?.built ? (
                      <div>
                        <dt>Built</dt>
                        <dd>
                          <b>
                            {homeFacts.built.lo}–{homeFacts.built.hi}
                          </b>
                        </dd>
                      </div>
                    ) : null}
                    {homeFacts?.sqft ? (
                      <div>
                        <dt>Size</dt>
                        <dd>
                          <b>
                            {homeFacts.sqft.lo.toLocaleString('en-US')}–
                            {homeFacts.sqft.hi.toLocaleString('en-US')} sq ft
                          </b>
                        </dd>
                      </div>
                    ) : null}
                    {profile.dues ? (
                      <div>
                        <dt>HOA dues</dt>
                        <dd>
                          <b>{profile.dues.display}</b>
                          {profile.dues.period}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                  {profile.homeValue ? <p className="fine">{profile.homeValue.headline}</p> : null}
                </div>
              ) : null}
              {profile.safety && profile.safety.rows.length > 0 ? (
                <div className="card">
                  <span className="n">Safety</span>
                  <h3>The nearest help, and the flood zone</h3>
                  <dl className="rows">
                    {profile.safety.rows.map((row) => (
                      <div key={row.label}>
                        <dt>{row.label}</dt>
                        <dd>
                          <b>{row.note ?? row.name}</b>
                          {row.note ? row.name : null}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
              {profile.highway ? (
                <div className="card">
                  <span className="n">Getting around</span>
                  <h3>
                    {profile.highway.display} {profile.highway.label}
                  </h3>
                  <p>{profile.highway.basis}</p>
                </div>
              ) : null}
            </div>
            {profile.sources.length > 0 ? (
              <p className="credits">
                Sources: {profile.sources.map((s) => s.name).join(' · ')}. As of {profile.asOf}.
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {photos.length > 0 ? (
        <section className="band">
          <div className="wrap">
            <h2 className="mid">In the tour</h2>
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
            <h2 className="mid">Homes for sale in {place.name}</h2>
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
            <h2 className="mid">Its own sites</h2>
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

/** "$690K", "$1.9M" — the card's own rounding. */
function usd(n: number): string {
  return n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    : `$${Math.round(n / 1000)}K`;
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
