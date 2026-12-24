import { BUILDER_HERO_TOUR, HELLO_EMAIL } from '@/lib/copy/site';
import { fetchSiteData, pickTours } from '@/lib/site/data';
import { Faq } from '../_components/Faq';
import { TourFrame } from '../_components/TourFrame';
import { siteMetadata } from '../_components/metadata';
import { BuilderForm } from './BuilderForm';

/**
 * Rendered per request, not prerendered. The tours are read inside
 * `fetchSiteData`, whose reads do not run at build time — a prerender got an
 * empty site (phase816 went out with a home page that had no tours). The data
 * itself is cached ten minutes, so a request is cheap.
 */
export const dynamic = 'force-dynamic';

export const generateMetadata = () =>
  siteMetadata({
    title: 'Percho for builders',
    description: 'Every community, shown as a place to live.',
    path: '/builders',
  });

/**
 * `/builders` — the Builders tab (phase811). There is nothing self-serve for a
 * builder, so the page's one action is a message — since phase869 a form at
 * the foot of the page, not a mailto: link. It names what exists — a tour
 * per community, its card's figures and the homes beside it, sharing — and no
 * price, report or builder page, none of which is built.
 */
export default async function BuildersPage() {
  const [tour] = pickTours((await fetchSiteData()).tours, [BUILDER_HERO_TOUR], 1);
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="eyebrow">For builders</p>
            <h1 className="pro">Every community, shown as a place to live.</h1>
            <p className="lede">
              A buyer who has seen the pool, the streets and the drive to school arrives at your
              sales center already wanting to live there.
            </p>
            <div className="cta">
              <a className="btn" href="#talk">
                Talk to us
              </a>
              <a className="btn line" href="#process">
                How it works
              </a>
            </div>
            <p className="note">{HELLO_EMAIL}. Name a community and we will send back its tour.</p>
          </div>
          {tour ? <TourFrame tour={tour} live /> : null}
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <h2 className="mid">What you get</h2>
          <div className="cards">
            <div className="card lead">
              <span className="n">The tour</span>
              <h3>A one-minute tour for each community.</h3>
              <p>
                The entrance, the amenities, the streets, then the schools, shops and parks around
                it. Narrated, and made to be watched on a phone.
              </p>
            </div>
            <div className="card">
              <span className="n">Your homes</span>
              <h3>Your homes beside it.</h3>
              <p>
                The community's card carries its price, year built, HOA fee and schools, and the
                homes for sale there are one tap from the tour.
              </p>
            </div>
            <div className="card">
              <span className="n">Reach</span>
              <h3>Made to be passed on.</h3>
              <p>
                Your sales team and the agents who bring you buyers can send the tour as a link or a
                video.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band" id="process">
        <div className="wrap">
          <h2 className="mid">How it works</h2>
          <ol className="steps">
            <li>
              <b>Name a community</b>
              <span>Send us its name. Photos or video of the amenities help, and we use them.</span>
            </li>
            <li>
              <b>We make its tour</b>
              <span>
                From the community itself and the places around it, with the facts a buyer asks
                about.
              </span>
            </li>
            <li>
              <b>It goes live</b>
              <span>
                In the Percho app, on the community's page at percho.co, and on a link your team can
                send.
              </span>
            </li>
          </ol>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap qa">
          <h2 className="mid">Questions</h2>
          <Faq
            items={[
              {
                q: 'What does it cost?',
                a: 'It depends on how many communities. Write to us and we will make a tour of one first, so you can see it before we talk about the rest.',
              },
              {
                q: 'What do you need from us?',
                a: "The community's name. If you have photos or video of the amenities and the streets, send them and we cut them in.",
              },
              {
                q: 'Where does the tour appear?',
                a: "In the Percho app's feed and search, on the community's page at percho.co, and on any link or video your team shares.",
              },
              {
                q: 'Do you cover markets outside Atlanta?',
                a: 'Most tours are around Atlanta today. Ask about yours.',
              },
            ]}
          />
        </div>
      </section>

      <section className="end" id="talk">
        <div className="wrap">
          <h2>Show the place, not only the model home.</h2>
          <BuilderForm />
          <p className="note">Or write to {HELLO_EMAIL}.</p>
        </div>
      </section>
    </>
  );
}
