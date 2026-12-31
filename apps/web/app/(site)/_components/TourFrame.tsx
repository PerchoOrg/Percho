'use client';

import { attachHls } from '@/app/_components/attach-hls';
import type { TourInApp } from '@/lib/site/data';
import { useEffect, useId, useRef, useState } from 'react';
import { InApp } from './InApp';

export type PlayableTour = {
  name: string;
  place: string;
  videoUrl: string;
  posterUrl: string;
  /**
   * The agent's face at the upper right, as a Spotlight has it all through;
   * gone from the second their own card comes on.
   */
  face?: { url: string; name: string; until: number };
  /** Drawn as the app draws a tour, inside its screen (`AppScreen`). */
  app?: TourInApp;
};

/** Told to every frame on the page when one turns its sound on, so only one is ever heard. */
export const SOUND_EVENT = 'percho:tour-sound';

/**
 * A tour, playing in the page where it stands (owner, 2026-12-08: 「视频要在网页
 * 里直接播放 不要跳转出来」 — the first version opened a player over the page).
 *
 * A tap on the picture pauses it and a tap starts it again (owner: 「点击视频
 * 应该可以暂停」), in both kinds of frame:
 *   - `live`, the tour beside a headline: it plays at once, muted and looping;
 *     its sound has a button of its own, which starts the tour over with sound.
 *   - otherwise a still with a play mark: the first tap plays it in place,
 *     with sound.
 * A browser only lets sound start from a tap, which is why neither starts
 * with it. Turning one frame's sound on quiets the others.
 *
 * The extra attributes keep WeChat's browser from swapping the video for its
 * own play button.
 */
export function TourFrame({ tour, live = false }: { tour: PlayableTour; live?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(live);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [closing, setClosing] = useState(false);
  const [at, setAt] = useState<number | null>(null);

  // The stream is attached when the frame first plays: at once for a live
  // frame, on the tap for a still one — a page of stills fetches no video.
  useEffect(() => {
    const video = ref.current;
    if (!started || !video) return;
    // A file kept with the site (the Agents page's) plays as it is; a stream goes through hls.js.
    let detach = () => {};
    const from = tour.app?.from;
    if (from) {
      const skip = () => {
        if (video.muted) video.currentTime = from;
      };
      video.addEventListener('loadedmetadata', skip, { once: true });
    }
    if (tour.videoUrl.endsWith('.mp4')) video.src = tour.videoUrl;
    else detach = attachHls(video, tour.videoUrl);
    video.play().catch(() => {});
    return detach;
  }, [started, tour.videoUrl, tour.app?.from]);

  // Another frame's sound came on: this one goes quiet.
  useEffect(() => {
    const onSound = (e: Event) => {
      const video = ref.current;
      if (!video || (e as CustomEvent<string>).detail === id) return;
      if (live) video.muted = true;
      else video.pause();
      setSound(false);
    };
    window.addEventListener(SOUND_EVENT, onSound);
    return () => window.removeEventListener(SOUND_EVENT, onSound);
  }, [id, live]);

  const announce = () => window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: id }));

  function tap() {
    const video = ref.current;
    if (!video) return;
    if (!started) {
      // A still frame's first tap: play it here, with sound.
      setStarted(true);
      setSound(true);
      announce();
      return;
    }
    if (video.paused) {
      video.play().catch(() => {});
      if (!video.muted) announce();
    } else {
      video.pause();
    }
  }

  function toggleSound() {
    const video = ref.current;
    if (!video) return;
    if (sound) {
      video.muted = true;
      setSound(false);
      return;
    }
    video.muted = false;
    video.currentTime = 0;
    video.play().catch(() => {});
    setSound(true);
    announce();
  }

  return (
    <div className="frame">
      <video
        ref={ref}
        muted={live}
        loop={live}
        playsInline
        preload="none"
        webkit-playsinline="true"
        x5-playsinline="true"
        x5-video-player-type="h5-page"
        x5-video-player-fullscreen="false"
        poster={tour.posterUrl}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          const { currentTime, duration } = e.currentTarget;
          if (tour.face) setClosing(currentTime >= tour.face.until);
          if (tour.app && duration > 0) setAt(currentTime / duration);
        }}
      />
      {tour.face ? (
        <img className={closing ? 'face off' : 'face'} src={tour.face.url} alt={tour.face.name} />
      ) : null}
      <button
        type="button"
        className="hit"
        onClick={tap}
        aria-label={playing ? `Pause the ${tour.name} tour` : `Play the ${tour.name} tour`}
      >
        {playing ? null : <span className="play" aria-hidden="true" />}
        <span className="tag">
          <span>
            <b>{tour.name}</b>
            {tour.place}
          </span>
        </span>
      </button>
      {tour.app ? <InApp app={tour.app} at={at} /> : null}
      {live ? (
        <button type="button" className="snd" onClick={toggleSound}>
          {sound ? 'Mute' : 'Play with sound'}
        </button>
      ) : null}
    </div>
  );
}
