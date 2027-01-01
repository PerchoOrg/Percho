import { adminsOnly } from '@/lib/auth/admins-only';
import { fetchCityDetail } from '@/lib/cities/detail';
import { sharedPageMetadata, siteOrigin } from '@/lib/share/app-links';
import { fetchSiteData } from '@/lib/site/data';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { AppLink, AppNote } from '../../_components/AppLink';
import { AppQr } from '../../_components/AppQr';
import { FactsCard } from '../../_components/FactsCard';
import { PlaceTile } from '../../_components/Tour';
import { TourFrame } from '../../_components/TourFrame';

/**
 * `/city/<slug>` — a city's page on the site (phase815), in place of the older
 * web product's. The city tour, its Facts, its rankings and figures each with the source
 * that published it, its schools, getting around, the neighborhoods in it that
 * have a tour, and the credits its photographs ask for.
 *
 * Kept for admins since phase1632, as a neighborhood's page is (`/c/<slug>`).
 */
const getCity = cache(fetchCityDetail);

/** The city's shared film, for whoever may not see this page. */
const film = (slug: string) => `/watch/city/${encodeURIComponent(slug)}`;

type Params = { params: Promise<{ slug: string }> };

const LEVELS = [
  ['elementary', 'Elementary'],
  ['middle', 'Middle'],
  ['high', 'High'],
  ['college', 'College'],
] as const;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  await adminsOnly(film(slug));
  const city = await getCity(slug);
  if (!city) return { title: 'City not found' };
  return sharedPageMetadata({
    title: `${city.name}, ${city.state}`,
    description: city.tagline,
    path: `/city/${city.slug}`,
    image: city.posterUrl ?? null,
    origin: siteOrigin(),
  });
}

export default async function CityPage({ params }: Params) {
  const { slug } = await params;
  await adminsOnly(film(slug));
  const city = await getCity(slug);
  if (!city) notFound();

  const here = `${city.name}, ${city.state}`;
  const neighborhoods = (await fetchSiteData()).tours.filter((t) => t.place === here);
  const videoUrl = city.bodyVideoUrl ?? city.videoUrl;

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="crumb">
              City ·{' '}
              {[city.county ? `${city.county} County` : null, city.state]
                .filter(Boolean)
                .join(', ')}
            </p>
            <h1 className="pro">{city.name}</h1>
            <p className="lede">{city.tagline}</p>
            <div className="cta">
              <AppLink source="page-city" className="btn">
                See it all in the Percho app
              </AppLink>
            </div>
            <AppNote />
          </div>
          {videoUrl ? (
            <TourFrame
              tour={{
                name: city.name,
                place: 'City tour',
                videoUrl,
                posterUrl: city.posterUrl ?? '',
              }}
              live
            />
          ) : null}
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <h2>The facts</h2>
          <div className="cards">
            {city.facts ? <FactsCard facts={city.facts} /> : null}
            {city.rankings.length > 0 ? (
              <div className="card">
                <span className="n">Rankings</span>
                <h3>Where others have placed it</h3>
                <dl className="rows">
                  {city.rankings.map((r) => (
                    <div key={`${r.rank}-${r.title}`}>
                      <dt>
                        {r.title}
                        <small>
                          <Source source={r.source} />
                        </small>
                      </dt>
                      <dd>
                        <b>{r.rank}</b>
                        {r.scope}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {city.stats.length > 0 ? (
              <div className="card">
                <span className="n">At a glance</span>
                <h3>The city in figures</h3>
                <dl className="rows">
                  {city.stats.map((s) => (
                    <div key={s.label}>
                      <dt>
                        {s.label}
                        {s.note ? <small>{s.note}</small> : null}
                      </dt>
                      <dd>
                        <b>{s.value}</b>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {city.education.schools.length > 0 ? (
              <div className="card">
                <span className="n">Schools</span>
                <h3>The schools it is known for</h3>
                <dl className="rows">
                  {LEVELS.flatMap(([level, label]) =>
                    city.education.schools
                      .filter((s) => s.level === level)
                      .map((s) => (
                        <div key={`${level}-${s.name}`}>
                          <dt>
                            {s.name}
                            <small>
                              {label} · <Source source={s.source} />
                            </small>
                          </dt>
                          <dd>
                            {s.rank ? <b>{s.rank}</b> : null}
                            {s.scope}
                          </dd>
                        </div>
                      )),
                  )}
                </dl>
                {city.education.note ? <p className="fine">{city.education.note}</p> : null}
              </div>
            ) : null}
            {city.gettingAround.length > 0 ? (
              <div className="card">
                <span className="n">Getting around</span>
                <h3>How far things are</h3>
                <dl className="rows">
                  {city.gettingAround.map((g) => (
                    <div key={g.label}>
                      <dt>{g.label}</dt>
                      <dd>
                        <b>{g.value}</b>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {neighborhoods.length > 0 ? (
        <section className="band">
          <div className="wrap">
            <h2>Neighborhoods in {city.name}</h2>
            <div className="mosaic">
              {neighborhoods.map((tour) => (
                <PlaceTile key={tour.slug} tour={tour} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="end grey">
        <div className="wrap">
          <h2>See all of {city.name} in the app.</h2>
          <AppLink source="page-city-end" className="btn">
            Get the iPhone app
          </AppLink>
          <AppNote />
          <AppQr />
          {city.credits.google.length > 0 ? (
            <p className="credits">
              Tour photos by {city.credits.google.map((n) => n.replace(/\.$/, '')).join(', ')}, via
              Google Maps.
            </p>
          ) : null}
          {city.credits.commons.length > 0 ? (
            <p className="credits">
              {city.credits.commons.map((c, i) => (
                <span key={c.url}>
                  {i > 0 ? ' · ' : null}
                  <a href={c.url} target="_blank" rel="noopener noreferrer">
                    {c.author}
                  </a>
                  {c.licence ? `, ${c.licence}` : ''}, via Wikimedia Commons
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}

/** Who published a figure, as a link to where they did when there is one. */
function Source({ source }: { source: { name: string; year?: number | string; url?: string } }) {
  const text = [source.name, source.year].filter(Boolean).join(' · ');
  return source.url ? (
    <a href={source.url} target="_blank" rel="noopener noreferrer">
      {text}
    </a>
  ) : (
    <>{text}</>
  );
}
