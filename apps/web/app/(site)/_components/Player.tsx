'use client';

import { attachHls } from '@/app/(public)/_components/feed/attach-hls';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppLink } from './AppLink';

export type PlayableTour = { name: string; place: string; videoUrl: string; posterUrl: string };

const PlayerContext = createContext<{ open: (tour: PlayableTour) => void; playing: boolean }>({
  open: () => {},
  playing: false,
});

/**
 * The site's one tour player: a tile, a city name or the hero opens the tour
 * over the page, with sound — the tap is the gesture a browser asks for before
 * it plays audio. One player for the whole site, so two tours never play at once.
 */
export function PlayerProvider({ children }: { children: ReactNode }) {
  const [tour, setTour] = useState<PlayableTour | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const close = useCallback(() => setTour(null), []);

  useEffect(() => {
    const video = videoRef.current;
    if (!tour || !video) return;
    const detach = attachHls(video, tour.videoUrl, { hd: true });
    video.play().catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      detach();
    };
  }, [tour, close]);

  return (
    <PlayerContext.Provider value={{ open: setTour, playing: tour !== null }}>
      {children}
      {tour ? (
        <div className="player on" role="dialog" aria-modal="true" aria-label={`${tour.name} tour`}>
          <button className="x" type="button" onClick={close} aria-label="Close">
            ✕
          </button>
          <video ref={videoRef} controls playsInline poster={tour.posterUrl} />
          <div className="meta">
            <p>
              <b>{tour.name}</b>
              <span>{tour.place}</span>
            </p>
            <AppLink source="landing-tour" className="btn">
              See more in the Percho app
            </AppLink>
          </div>
        </div>
      ) : null}
    </PlayerContext.Provider>
  );
}

/** Anything that plays a tour when tapped: a tile, a city's name, the hero's frame. */
export function PlayButton({
  tour,
  className,
  label,
  children,
}: {
  tour: PlayableTour;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  const { open } = useContext(PlayerContext);
  return (
    <button type="button" className={className} aria-label={label} onClick={() => open(tour)}>
      {children}
    </button>
  );
}

/**
 * The tour that plays beside a headline: muted, looping, and still while the
 * player is open over it. The extra attributes keep WeChat's browser from
 * swapping the video for its own play button.
 */
export function HeroVideo({ videoUrl, posterUrl }: { videoUrl: string; posterUrl: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const { playing } = useContext(PlayerContext);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    return attachHls(video, videoUrl);
  }, [videoUrl]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (playing) video.pause();
    else video.play().catch(() => {});
  }, [playing]);

  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      autoPlay
      webkit-playsinline="true"
      x5-playsinline="true"
      x5-video-player-type="h5-page"
      x5-video-player-fullscreen="false"
      poster={posterUrl}
    />
  );
}
