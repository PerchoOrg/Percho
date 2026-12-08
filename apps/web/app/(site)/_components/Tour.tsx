import type { SiteTour } from '@/lib/site/data';
import { HeroVideo, PlayButton } from './Player';

/** A neighborhood as a tile: its cover, its name and the card's figures. Tapping plays its tour. */
export function TourTile({ tour, big = false }: { tour: SiteTour; big?: boolean }) {
  return (
    <PlayButton tour={tour} className={big ? 'tile big' : 'tile'}>
      <span className="cover">
        <img loading="lazy" src={tour.cover} alt="" />
        <span className="play" aria-hidden="true" />
      </span>
      <span className="t-name">{tour.name}</span>
      <span className="t-place">{tour.place}</span>
      <span className="t-fig">
        {tour.price ? <b>{tour.price}</b> : null}
        {tour.facts.join(' · ')}
      </span>
    </PlayButton>
  );
}

/** The tour beside a headline: playing muted, and opening with sound on a tap. */
export function TourFrame({ tour, label }: { tour: SiteTour; label: string }) {
  return (
    <PlayButton tour={tour} className="frame" label={`Play the ${tour.name} tour with sound`}>
      <HeroVideo videoUrl={tour.videoUrl} posterUrl={tour.posterUrl} />
      <span className="tag">
        <span>
          <b>{tour.name}</b>
          {tour.place}
        </span>
        <i>{label}</i>
      </span>
    </PlayButton>
  );
}
