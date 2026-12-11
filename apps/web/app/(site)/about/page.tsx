import { FACT_SOURCES, HELLO_EMAIL } from '@/lib/copy/site';
import Link from 'next/link';
import { siteMetadata } from '../_components/metadata';

/** Per request, as `/` is: the link card's picture comes from `fetchSiteData`, which a prerender cannot read. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () => siteMetadata({ title: 'About Percho', path: '/about' });

/**
 * `/about` — the About tab (phase811): why Percho exists, what it is and is
 * not, and where its facts come from. Not how the tours are made (owner,
 * 2026-12-08: 「不用说我们怎么做的什么AI-assisted」).
 */
export default function AboutPage() {
  return (
    // The page's width is the site's `wrap`, so its left edge is the logo's as on every other
    // page (phase930); only the text column keeps `prose`'s reading width.
    <div className="wrap">
      <div className="prose">
        <p className="eyebrow">About</p>
        <h1>A listing shows you a house. Percho shows you where you would live.</h1>
        <p className="big">
          Most of what decides whether you are happy in a home is outside it: the school, the drive,
          the grocery run, the pool your kids will spend the summer in. Photos of a kitchen tell you
          none of that.
        </p>
        <p>
          Percho makes a short video tour of a neighborhood, then puts the facts beside it. You can
          know a place the way a local does before you fly out, or before you spend a weekend
          driving it.
        </p>

        <h2>What Percho is, and is not</h2>
        <p>
          Percho is a home-discovery platform. It is not a real estate broker, and it does not buy
          or sell homes. Homes for sale come from the local MLS, and each names its listing broker.
        </p>
        <p>
          Percho does not rate a neighborhood by who lives there, or say who a neighborhood is for.
        </p>

        <h2>Where the facts come from</h2>
        <dl>
          {FACT_SOURCES.map((s) => (
            <div key={s.fact}>
              <dt>{s.fact}</dt>
              <dd>{s.source}</dd>
            </div>
          ))}
        </dl>

        <h2>Get in touch</h2>
        <p>
          <a href={`mailto:${HELLO_EMAIL}`}>{HELLO_EMAIL}</a> for anything. Every address we answer
          is on <Link href="/contact">the contact page</Link>.
        </p>
      </div>
    </div>
  );
}
