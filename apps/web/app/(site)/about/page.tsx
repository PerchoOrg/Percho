import { HELLO_EMAIL, VISION } from '@/lib/copy/site';
import Link from 'next/link';
import { siteMetadata } from '../_components/metadata';

/** Per request, as `/` is: the link card's picture comes from `fetchSiteData`, which a prerender cannot read. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () => siteMetadata({ title: 'About Percho', path: '/about' });

/**
 * `/about` — the About tab (phase811): what is wrong with choosing a
 * neighborhood today, what Percho does about it, what it is and is not, and
 * where it is going (phase934; owner: 「去掉Where the facts come from 文字不要只在左边
 * 可以多讲讲我们的vision current situation or problems, and our solutions」 — the
 * sources stay on `/`). Not how the tours are made (owner, 2026-12-08: 「不用说
 * 我们怎么做的什么AI-assisted」). No counts of what Percho covers: the site
 * does not count it (2026-12-08).
 */
export default function AboutPage() {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="eyebrow">About</p>
            <h1 className="pro">
              A listing shows you a house. Percho shows you where you would live.
            </h1>
          </div>
          <p className="lede">
            Percho makes a short video tour of a neighborhood, then puts the facts and the homes for
            sale beside it. You can know a place the way a local does before you fly out, or before
            you spend a weekend driving it.
          </p>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <p className="eyebrow">The problem</p>
          <h2 className="mid">Buyers choose a neighborhood with the least to go on.</h2>
          <p className="sub">
            The house gets photos, a floor plan and a price. The place it sits in, where a family
            will spend the next ten years, gets a pin on a map.
          </p>
          <div className="cards">
            <div className="card lead">
              <span className="n">The listing</span>
              <h3>A listing stops at the property line.</h3>
              <p>
                Most of what decides whether you are happy in a home is outside it: the school, the
                drive, the grocery run, the pool your kids will spend the summer in. Photos of a
                kitchen tell you none of that.
              </p>
            </div>
            <div className="card">
              <span className="n">The visit</span>
              <h3>Seeing a place takes a trip.</h3>
              <p>
                A buyer moving from out of town gets a weekend, maybe two, to drive around. That is
                rarely enough to know one neighborhood, let alone choose between five.
              </p>
            </div>
            <div className="card">
              <span className="n">The facts</span>
              <h3>The facts are scattered.</h3>
              <p>
                School results on one site, flood maps on another, the drive in a map app, prices
                somewhere else. Nobody puts them together for one neighborhood.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <p className="eyebrow">What Percho does</p>
          <h2 className="mid">So we bring the neighborhood to the buyer.</h2>
          <p className="sub">Everything a visit would tell you, in one place, on your phone.</p>
          <div className="made four">
            <div>
              <b>A tour of the place</b>
              <span>
                A short, narrated video of each neighborhood and city: the entrance, the pool, the
                streets, and the parks and shops around it.
              </span>
            </div>
            <div>
              <b>The facts beside it</b>
              <span>
                Schools, home prices, the drive to the highway, the nearest hospital and fire
                station, the flood zone. Each from the source that publishes it.
              </span>
            </div>
            <div>
              <b>The homes for sale there</b>
              <span>
                Homes listed in the neighborhood, from the local MLS, each with its broker.
              </span>
            </div>
            <div>
              <b>More of what you like</b>
              <span>
                Like a place or pass on it, and Percho shows you more of the kind you like.
              </span>
            </div>
          </div>
          <p className="sub about-also">
            Agents send the tours to their clients with their name on them. Builders get a tour of
            each community they build. <Link href="/agents">For agents ›</Link>{' '}
            <Link href="/builders">For builders ›</Link>
          </p>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <h2 className="mid">What Percho is, and is not</h2>
          <div className="cards">
            <div className="card">
              <span className="n">Percho is</span>
              <h3>Where you get to know a neighborhood.</h3>
              <p>
                A home-discovery platform for buyers, the agents who help them, and the builders who
                build there. It sits beside the listing sites, not in place of them: get to know the
                neighborhood here, and the house will follow.
              </p>
            </div>
            <div className="card">
              <span className="n">Percho is not</span>
              <h3>A broker, or a judge of who belongs.</h3>
              <p>
                Percho does not buy or sell homes. Homes for sale come from the local MLS, and each
                names its listing broker. Percho does not rate a neighborhood by who lives there, or
                say who a neighborhood is for.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <p className="eyebrow">Where we are going</p>
          <h2 className="mid">{VISION}</h2>
          <div className="about-two">
            <div>
              <b>Today</b>
              <p>
                Percho starts around Atlanta: neighborhoods and cities across the metro, each with
                its tour, its facts and its homes for sale, in an app on your iPhone.
              </p>
            </div>
            <div>
              <b>Next</b>
              <p>
                Every neighborhood a buyer might move to, wherever they are moving from. Choosing
                where to live should not take a plane ticket.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="band grey">
        <div className="wrap">
          <h2 className="mid">Get in touch</h2>
          <p className="sub">
            <a href={`mailto:${HELLO_EMAIL}`}>{HELLO_EMAIL}</a> for anything. Every address we
            answer is on <Link href="/contact">the contact page</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
