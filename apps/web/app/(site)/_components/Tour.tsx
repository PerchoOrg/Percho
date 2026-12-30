import type { SiteTour } from '@/lib/site/data';
import Link from 'next/link';
import { type PlayableTour, TourFrame } from './TourFrame';

/** One of the Buyers page's sample tours: the frame, and under it what the app's card says of the place. */
export function SampleTour({
  tour,
  price,
  facts = [],
}: {
  tour: PlayableTour;
  price?: string | null;
  facts?: readonly string[];
}) {
  return (
    <div className="sample">
      <TourFrame tour={tour} />
      {price || facts.length > 0 ? (
        <p className="t-fig">
          {price ? <b>{price}</b> : null}
          {facts.join(' · ')}
        </p>
      ) : null}
    </div>
  );
}

/** A neighborhood as a way to its own page — on a city's page, where its tour is one tap further. */
export function PlaceTile({ tour }: { tour: SiteTour }) {
  return (
    <Link className="tile" href={`/c/${tour.slug}`}>
      <span className="cover">
        <img loading="lazy" src={tour.cover} alt="" />
      </span>
      <span className="t-name">{tour.name}</span>
      <span className="t-place">{tour.place}</span>
      <span className="t-fig">
        {tour.price ? <b>{tour.price}</b> : null}
        {tour.facts.join(' · ')}
      </span>
    </Link>
  );
}
