import { VISION } from '@/lib/copy/site';
import { siteMetadata } from '../_components/metadata';

/** Per request, as `/` is: the link card's picture comes from `fetchSiteData`, which a prerender cannot read. */
export const dynamic = 'force-dynamic';

export const generateMetadata = () => siteMetadata({ title: 'About Percho', path: '/about' });

/**
 * `/about` — the About tab (phase811): who Percho is and what it does, in three
 * paragraphs (phase939; owner: 「太复杂了 就写三段话 就行了 focus 在 who are we
 * and what we do」, and of phase938's head: 「第一段format只占据了左边」) — the
 * title (`VISION`; owner: 「大字改成Live there before you move there.」) on the
 * left half, the words on the right. Not how the tours are made
 * (owner, 2026-12-08: 「不用说我们怎么做的什么AI-assisted」); no counts of what
 * Percho covers (2026-12-08).
 */
export default function AboutPage() {
  return (
    <div className="wrap about">
      <div>
        <p className="eyebrow">About</p>
        <h1 className="pro">{VISION}</h1>
      </div>
      <div className="about-words">
        <p>
          Percho is a small team with one belief: where you live matters as much as the house you
          live in. A listing shows you the kitchen and the square feet. It shows you almost nothing
          of the school, the drive, or the parks and shops you will live with for years.
        </p>
        <p>
          So we make the neighborhood something you can see. For each neighborhood and city, Percho
          makes a short, narrated video tour and puts the facts beside it: the schools, home prices,
          the drive to the highway, the nearest hospital and fire station, the flood zone, and the
          homes for sale there. You can know a place the way a local does before you ever go.
        </p>
        <p>
          Percho is for home buyers, and for the agents and builders who help them: agents send our
          tours to their clients with their name on them, and builders show each community they
          build. We start around Atlanta, in an app on your iPhone. Percho is not a real estate
          broker and does not buy or sell homes.
        </p>
      </div>
    </div>
  );
}
