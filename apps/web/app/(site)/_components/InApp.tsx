import type { TourInApp } from '@/lib/site/data';
import { subtitleAt } from '@percho/shared/subtitles';

/**
 * What the app draws over a tour: the place in the picture, the words being
 * said, how far it has come, and its two buttons (a picture of them, no more:
 * a tap anywhere here pauses the tour). `at` is null until it plays.
 */
export function InApp({ app, at }: { app: TourInApp; at: number | null }) {
  const place = app.places.find((p) => (at ?? 0) < p.until) ?? app.places.at(-1);
  const line = at === null ? null : subtitleAt(app.subtitles, at);
  return (
    <div className="in-app" aria-hidden="true">
      {at !== null && place ? (
        <span className="at">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5Z" />
          </svg>
          <b>{place.name}</b>
        </span>
      ) : null}
      <span className="round">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 11 12 4l8 7v9h-5v-5H9v5H4Z" />
        </svg>
        Homes
      </span>
      <span className="round">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.6v.2" />
        </svg>
        Explore
      </span>
      {line ? <p>{line.punctuated ?? line.text}</p> : null}
      <span className="progress">
        <i style={{ width: `${(at ?? 0) * 100}%` }} />
      </span>
    </div>
  );
}
