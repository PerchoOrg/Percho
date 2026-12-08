import { FACT_SOURCES, HERO_TOUR, LEAD_TOUR, TOUR_TILES, VISION } from '@/lib/copy/site';
import { fetchSiteData, pickTours } from '@/lib/site/data';
import Link from 'next/link';
import { AppLink, AppNote } from './_components/AppLink';
import { AppQr } from './_components/AppQr';
import { Faq } from './_components/Faq';
import { PlayButton } from './_components/Player';
import { TourFrame, TourTile } from './_components/Tour';
import { siteMetadata } from './_components/metadata';

/**
 * Rendered per request, not prerendered. The tours are read inside
 * `fetchSiteData`, whose reads do not run at build time — a prerender got an
 * empty site (phase816 went out with a home page that had no tours). The data
 * itself is cached ten minutes, so a request is cheap.
 */
export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  siteMetadata({ title: `Percho — ${VISION.replace(/\.$/, '')}`, path: '/' });

/**
 * `/` — the Buyers tab, and where the address lands (phase811). The line, a
 * tour playing, then what other landing pages carry: the figures, the tours,
 * how it works on the app's own screens, where the facts come from, every
 * neighborhood by town, the questions, and the app again.
 */
export default async function BuyersPage() {
  const site = await fetchSiteData();
  const [hero] = pickTours(site.tours, [HERO_TOUR], 1);
  const [lead, ...tiles] = pickTours(
    site.tours.filter((t) => t !== hero),
    [LEAD_TOUR, ...TOUR_TILES],
    5,
  );
  // To the hundred below: the count moves with every tour made.
  const places = Math.floor(site.placeCount / 100) * 100;

  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <h1>{VISION}</h1>
            <p className="lede">
              A one-minute video tour of a neighborhood, then everything a visit would tell you: the
              schools, the drive, the prices and what is around it.
            </p>
            <div className="cta">
              <AppLink source="landing-hero" className="btn">
                Get the iPhone app
              </AppLink>
              <a className="btn line" href="#tours">
                Watch a tour
              </a>
            </div>
            <AppNote />
            <AppQr />
          </div>
          {hero ? <TourFrame tour={hero} label="Play with sound" /> : null}
        </div>
      </section>

      {site.tours.length > 0 ? (
        <div className="nums">
          <div className="wrap">
            <div>
              <b>{site.tours.length}</b>
              <span>neighborhood tours</span>
            </div>
            <div>
              <b>{site.cityTours.length}</b>
              <span>city tours</span>
            </div>
            <div>
              <b>{places > 0 ? `${places}+` : site.placeCount}</b>
              <span>places around them, photographed</span>
            </div>
          </div>
        </div>
      ) : null}

      {lead ? (
        <section className="band grey" id="tours">
          <div className="wrap">
            <div className="head2">
              <h2>
                Pick a neighborhood.
                <br />
                Watch its tour.
              </h2>
              <p className="sub">Most of them north of Atlanta so far. Tap one to play it here.</p>
            </div>
            <div className="mosaic">
              <TourTile tour={lead} big />
              {tiles.map((tour) => (
                <TourTile key={tour.slug} tour={tour} />
              ))}
            </div>
            {site.cityTours.length > 0 ? (
              <p className="citytours">
                <b>City tours</b>
                {site.cityTours.map((city) => (
                  <PlayButton
                    key={city.slug}
                    className="citylink"
                    tour={{ ...city, place: 'City tour' }}
                  >
                    {city.name}
                  </PlayButton>
                ))}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="band" id="how">
        <div className="wrap">
          <p className="eyebrow">How it works</p>
          <h2>After the tour, what a visit would tell you.</h2>
          <p className="sub">
            Moving from another city, or just another side of town. See how a place lives before you
            spend a weekend driving it.
          </p>
          <div className="phones">
            <div className="phone left">
              <img
                loading="lazy"
                src="/site/app-02.jpg"
                alt="A neighborhood's page in the Percho app"
              />
              <span className="n">1</span>
              <h3>Watch the tour, read the facts</h3>
              <p>
                How the schools rank, the nearest hospital, the flood zone, what homes sell for.
              </p>
            </div>
            <div className="phone lead">
              <img
                loading="lazy"
                src="/site/app-04.jpg"
                alt="The places around a neighborhood in the Percho app"
              />
              <span className="n">2</span>
              <h3>See what is around it</h3>
              <p>
                Groceries, parks, restaurants and schools near the neighborhood, each with a photo
                and the distance.
              </p>
            </div>
            <div className="phone right">
              <img loading="lazy" src="/site/app-07.jpg" alt="Search in the Percho app" />
              <span className="n">3</span>
              <h3>Keep the ones that fit</h3>
              <p>
                Search by price, school grade, a lake, a golf course. Compare three side by side.
              </p>
            </div>
          </div>
          <div className="act">
            <AppLink source="landing-buyers" className="btn">
              Get the iPhone app
            </AppLink>
            <AppNote />
          </div>
          <div className="facts">
            <h3>Where the facts come from</h3>
            <dl>
              {FACT_SOURCES.map((s) => (
                <div key={s.fact}>
                  <dt>{s.fact}</dt>
                  <dd>{s.source}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {site.towns.length > 0 ? (
        <section className="band grey" id="where">
          <div className="wrap">
            <div className="head2">
              <h2 className="mid">Where Percho is</h2>
              <p className="sub">Not here yet? Search for it in the app and tap Request.</p>
            </div>
            <div className="dir">
              {site.towns.map((town) => (
                <div className="town" key={town.name}>
                  <h3>
                    {town.name} <span>{town.neighborhoods.length}</span>
                  </h3>
                  <p>
                    {town.neighborhoods.map((n, i) => (
                      <span key={n.slug}>
                        {i > 0 ? ' · ' : null}
                        <Link href={`/c/${n.slug}`}>{n.name}</Link>
                      </span>
                    ))}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="band" id="questions">
        <div className="wrap qa">
          <h2 className="mid">Questions</h2>
          <Faq
            items={[
              {
                q: 'Is Percho free?',
                a: 'Yes. The app is free on the App Store, and you can watch tours without making an account.',
              },
              {
                q: 'Is there an Android app?',
                a: 'The app is on iPhone. On an Android phone or a computer, every tour plays on this site.',
              },
              {
                q: 'Which areas do you cover?',
                a: `${site.tours.length} neighborhoods and ${site.cityTours.length} cities so far, most of them in the suburbs north of Atlanta. If yours is missing, search for it in the app and tap Request.`,
              },
              {
                q: 'How are the tours made?',
                a: 'Each tour is cut from real photographs of the neighborhood and the places around it. The camera movement in some shots is AI-assisted, and the narration is a computer voice.',
              },
              {
                q: 'Where do the numbers come from?',
                a: "Public sources: the state's school results, FEMA's flood maps, OpenStreetMap, and recent home sales from the local MLS. Each is named above.",
              },
              {
                q: 'Is Percho a real estate broker?',
                a: 'No. Percho is a home-discovery platform. Homes for sale come from the local MLS and each one names its listing broker.',
              },
            ]}
          />
        </div>
      </section>

      <section className="end grey">
        <div className="wrap">
          <h2>{VISION}</h2>
          <AppLink source="landing-end" className="btn">
            Get the iPhone app
          </AppLink>
          <AppNote />
          <AppQr />
        </div>
      </section>
    </>
  );
}
