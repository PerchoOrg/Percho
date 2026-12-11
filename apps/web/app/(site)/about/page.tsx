import { HELLO_EMAIL, VISION } from '@/lib/copy/site';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { siteMetadata } from '../_components/metadata';

/** Per request, as `/` is: the link card's picture comes from `fetchSiteData`, which a prerender cannot read. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () => siteMetadata({ title: 'About Percho', path: '/about' });

/** What Percho puts in front of a buyer, one line each. */
const DOES = [
  {
    what: 'A tour',
    text: 'A short, narrated video of each neighborhood and city: the entrance, the pool, the streets, and the parks and shops around it.',
  },
  {
    what: 'The facts',
    text: 'Schools, home prices, the drive to the highway, the nearest hospital and fire station, the flood zone.',
  },
  {
    what: 'The homes',
    text: 'The homes for sale in the neighborhood, from the local MLS, each with its listing broker.',
  },
  {
    what: 'For you',
    text: 'Like a place or pass on it, and Percho shows you more of the kind you like.',
  },
] as const;

/**
 * `/about` — the About tab (phase811): what is wrong with choosing a
 * neighborhood today, what Percho does about it, what it is not, and where it
 * is going. One shape all the way down (phase938; owner on phase934's bands and
 * cards: 「about页面太乱了 你再重新做一下」): the title, then a row per part —
 * its name on the left, its words on the right — on the text pages' grid, white,
 * no cards. Not how the tours are made (owner, 2026-12-08: 「不用说我们怎么做的
 * 什么AI-assisted」); no counts of what Percho covers (2026-12-08).
 */
export default function AboutPage() {
  return (
    <div className="wrap about">
      <header className="about-head">
        <p className="eyebrow">About</p>
        <h1 className="pro">A listing shows you a house. Percho shows you where you would live.</h1>
        <p className="lede">
          Percho makes a short video tour of a neighborhood and puts the facts and the homes for
          sale beside it, so you can know a place the way a local does before you ever go.
        </p>
      </header>

      <Row title="The problem">
        <p>
          When you buy a home, you also choose a school, a commute, and the parks and shops you will
          live with for years. The listing shows none of that: photos of the kitchen, the square
          feet, a pin on a map.
        </p>
        <p>
          The rest is scattered. School results on one site, flood maps on another, the drive in a
          map app. And seeing the place takes a trip: a buyer moving from out of town gets a
          weekend, maybe two, to drive around.
        </p>
      </Row>

      <Row title="What Percho does">
        <p>Percho brings the neighborhood to you, on your phone.</p>
        <dl className="about-does">
          {DOES.map((d) => (
            <div key={d.what}>
              <dt>{d.what}</dt>
              <dd>{d.text}</dd>
            </div>
          ))}
        </dl>
        <p>
          Agents send the tours to their clients with their name on them, and builders get a tour of
          each community they build. More on the <Link href="/agents">agents</Link> and{' '}
          <Link href="/builders">builders</Link> pages.
        </p>
      </Row>

      <Row title="What Percho is not">
        <p>
          Percho is not a real estate broker, and it does not buy or sell homes. It sits beside the
          listing sites, not in place of them.
        </p>
        <p>
          Percho does not rate a neighborhood by who lives there, or say who a neighborhood is for.
        </p>
      </Row>

      <Row title="Where we are going">
        <p className="about-vision">{VISION}</p>
        <p>
          Today Percho covers neighborhoods and cities around Atlanta, in an app on your iPhone.
          Next, every neighborhood a buyer might move to, wherever they are moving from. Choosing
          where to live should not take a plane ticket.
        </p>
      </Row>

      <Row title="Get in touch">
        <p>
          <a href={`mailto:${HELLO_EMAIL}`}>{HELLO_EMAIL}</a> for anything. Every address we answer
          is on <Link href="/contact">the contact page</Link>.
        </p>
      </Row>
    </div>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="about-row">
      <h2>{title}</h2>
      <div>{children}</div>
    </section>
  );
}
