import { HERO_TOUR, SAMPLE_CITY_TOUR, SAMPLE_TOURS, VISION } from '@/lib/copy/site';
import { fetchSiteData, pickTours } from '@/lib/site/data';
import { atLeast, fetchSiteFigures } from '@/lib/site/figures';
import { AppLink, AppNote } from '../_components/AppLink';
import { AppQr } from '../_components/AppQr';
import { AppScreen } from '../_components/AppScreen';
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

/** What the app does for a buyer: the App Store's own words and pictures (phase1626). */
const SCREENS = [
  {
    name: 'facts',
    title: ['The facts a listing', 'leaves out'],
    line: 'Perks, good to know, and heads up',
    alt: "A neighborhood's page in the app: its perks, what is good to know and what to look out for",
  },
  {
    name: 'around',
    title: ['Schools, shops', 'and the drive'],
    line: 'Everything around it, on one page',
    alt: 'The schools, shops and drives around a neighborhood, in the app',
  },
  {
    name: 'search',
    title: ['Search the map', 'your way'],
    line: 'By city, price, home type or commute',
    alt: 'Search in the app: neighborhoods on a map, and the list of them',
  },
  {
    name: 'saved',
    title: ['Save the places', 'you like'],
    line: 'All in one tab, ready to compare',
    alt: 'Saved neighborhoods in the app, a wide photograph each',
  },
  {
    name: 'compare',
    title: ['Compare them', 'side by side'],
    line: 'Price, HOA, schools and the drive',
    alt: 'Three neighborhoods side by side in the app',
  },
] as const;

/**
 * `/buyers` — the Buyers tab (phase811; at `/` until 2026-12-29). The line and a
 * tour playing in the app's own screen, the app's other screens for a buyer, a
 * few more tours to play in place, the questions, and the app again.
 *
 * It is a sample, not a catalogue (owner, 2026-12-08: 「不需要把现在的内容全部搬
 * 到这个landing page上 就是打个样 然后让人下载app去看」): no list of
 * neighborhoods, and the count of tours is read (`figures.ts`), not written.
 */
export default async function BuyersPage() {
  const [site, figures] = await Promise.all([fetchSiteData(), fetchSiteFigures()]);
  // This one or none: the screen it plays in is a picture of this neighborhood's.
  const hero = site.tours.find((t) => t.slug === HERO_TOUR);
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
              Narrated tours of real neighborhoods, and everything a visit would tell you.
            </p>
            <div className="cta">
              <AppLink source="landing-hero" className="btn">
                Get the iPhone app
              </AppLink>
              <a className="btn line" href="#tours">
                More tours
              </a>
            </div>
            <AppNote />
            <AppQr />
          </div>
          <AppScreen name="tour" alt="A neighborhood's tour playing in the Percho app" first>
            {hero ? <TourFrame tour={hero} live /> : null}
          </AppScreen>
        </div>
      </section>

      <section className="band shots-band" id="how">
        <div className="wrap shots">
          {SCREENS.map((screen) => (
            <article key={screen.name} className={`shot ${screen.name}`}>
              <h2>
                {screen.title[0]}
                <br />
                {screen.title[1]}
              </h2>
              <p>{screen.line}</p>
              <AppScreen name={screen.name} alt={screen.alt} />
            </article>
          ))}
        </div>
      </section>

      {samples.length > 0 ? (
        <section className="band grey" id="tours">
          <div className="wrap">
            <div className="head2">
              <h2>Watch another tour.</h2>
              <p className="sub">
                {figures
                  ? `The app has more than ${atLeast(figures.tours).replace('+', '')}.`
                  : 'The app has many more.'}
              </p>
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

      <section className="band" id="questions">
        <div className="wrap qa">
          <h2>Questions</h2>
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
                a: 'All of Greater Atlanta, with cities and metro areas across the country. The app has every neighborhood and city. If yours is missing, search for it there and tap Request.',
              },
              {
                q: 'Where do the numbers come from?',
                a: "Public sources: the state's school results, FEMA's flood maps, the FBI's crime figures and OpenStreetMap, with recent home sales from the local MLS. The places nearby and the usual traffic come from Google.",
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
