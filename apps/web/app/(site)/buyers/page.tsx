import { FACT_SOURCES, HERO_TOUR, SAMPLE_CITY_TOUR, SAMPLE_TOURS, VISION } from '@/lib/copy/site';
import { fetchSiteData, pickTours } from '@/lib/site/data';
import { AppLink, AppNote } from '../_components/AppLink';
import { AppQr } from '../_components/AppQr';
import { Faq } from '../_components/Faq';
import { SampleTour } from '../_components/Tour';
import { TourFrame } from '../_components/TourFrame';
import { siteMetadata } from '../_components/metadata';

/**
 * Rendered per request, not prerendered. The tours are read inside
 * `fetchSiteData`, whose reads do not run at build time — a prerender got an
 * empty site (phase816 went out with a home page that had no tours). The data
 * itself is cached ten minutes, so a request is cheap.
 */
export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  siteMetadata({ title: `Percho — ${VISION.replace(/\.$/, '')}`, path: '/buyers' });

/**
 * `/buyers` — the Buyers tab (phase811; at `/` until 2026-12-29). The line, a
 * tour playing, a few more to play in place, how the app works on its own
 * screens, where the facts come from, the questions, and the app again.
 *
 * It is a sample, not a catalogue (owner, 2026-12-08: 「不需要把现在的内容全部搬
 * 到这个landing page上 就是打个样 然后让人下载app去看」): no count of tours, no
 * list of neighborhoods — nothing that has to change when Percho adds a place.
 */
export default async function BuyersPage() {
  const site = await fetchSiteData();
  const [hero] = pickTours(site.tours, [HERO_TOUR], 1);
  const samples = pickTours(
    site.tours.filter((t) => t !== hero),
    SAMPLE_TOURS,
    SAMPLE_TOURS.length,
  );
  const city = site.cityTours.find((c) => c.slug === SAMPLE_CITY_TOUR) ?? site.cityTours[0];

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
          {hero ? <TourFrame tour={hero} live /> : null}
        </div>
      </section>

      {samples.length > 0 ? (
        <section className="band grey" id="tours">
          <div className="wrap">
            <div className="head2">
              <h2>Watch a tour.</h2>
              <p className="sub">A few to start with. The app has every neighborhood and city.</p>
            </div>
            <div className="samples">
              {samples.map((tour) => (
                <SampleTour
                  key={tour.slug}
                  // The still is the place's chosen cover, not the tour's first frame — often its sign.
                  tour={{ ...tour, posterUrl: tour.cover }}
                  price={tour.price}
                  facts={tour.facts}
                />
              ))}
              {city ? <SampleTour tour={{ ...city, place: 'City tour' }} /> : null}
            </div>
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
            <div className="phone">
              <img
                loading="lazy"
                src="/site/app-place.jpg"
                alt="A neighborhood's page in the Percho app"
              />
              <span className="n">1</span>
              <h3>Watch the tour, read the facts</h3>
              <p>
                The perks, what is good to know and what to look out for, then the schools, the
                nearest hospital, the flood zone and what homes sell for.
              </p>
            </div>
            <div className="phone">
              <img
                loading="lazy"
                src="/site/app-nearby.jpg"
                alt="The places around a neighborhood in the Percho app"
              />
              <span className="n">2</span>
              <h3>See what is around it</h3>
              <p>
                Groceries, parks, restaurants and schools near the neighborhood, each with a photo
                and the distance.
              </p>
            </div>
            <div className="phone">
              <img loading="lazy" src="/site/app-search.jpg" alt="Search in the Percho app" />
              <span className="n">3</span>
              <h3>Search the way you would ask</h3>
              <p>
                By price, school rating, a lake or a golf course. Or say where work is and how long
                a rush-hour drive you will take.
              </p>
            </div>
            <div className="phone">
              <img
                loading="lazy"
                src="/site/app-compare.jpg"
                alt="Three neighborhoods compared in the Percho app"
              />
              <span className="n">4</span>
              <h3>Keep the ones that fit</h3>
              <p>
                Save the places you like and compare up to five side by side: price, home size, HOA
                fee, the drive, the schools.
              </p>
            </div>
          </div>
          <div className="made">
            <div>
              <b>Homes for sale</b>
              <span>
                Each neighborhood shows the homes on the market there, from the local MLS.
              </span>
            </div>
            <div>
              <b>Ask an agent</b>
              <span>Write to an agent who knows the neighborhood, without leaving the app.</span>
            </div>
            <div>
              <b>In your language</b>
              <span>
                English, Chinese, Korean, Spanish or Vietnamese, the tours&apos; subtitles included.
              </span>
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
                q: 'What languages is the app in?',
                a: "English, Chinese, Korean, Spanish and Vietnamese. It opens in your phone's language, and the tours' subtitles follow it. The narrator speaks English.",
              },
              {
                q: 'Which areas do you cover?',
                a: 'Mostly the suburbs north of Atlanta, and more all the time. The app has every neighborhood and city. If yours is missing, search for it there and tap Request.',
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
