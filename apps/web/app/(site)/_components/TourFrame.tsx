'use client';

import { attachHls } from '@/app/_components/attach-hls';
import { useEffect, useId, useRef, useState } from 'react';

export type PlayableTour = { name: string; place: string; videoUrl: string; posterUrl: string };

/** Told to every frame on the page when one turns its sound on, so only one is ever heard. */
const SOUND_EVENT = 'percho:tour-sound';

/**
 * A tour, playing in the page where it stands (owner, 2026-12-08: 「视频要在网页
 * 里直接播放 不要跳转出来」 — the first version opened a player over the page).
 *
 * `live` is the tour beside a headline: it plays at once, muted and looping,
 * and a tap turns its sound on from the start; another tap turns it off.
 * Without `live` the frame is a still with a play mark, and a tap plays it in
 * place with sound and the browser's own controls. A browser only lets sound
 * start from a tap, which is why neither starts with it.
 *
 * The extra attributes keep WeChat's browser from swapping the video for its
 * own play button.
 */
export function TourFrame({ tour, live = false }: { tour: PlayableTour; live?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(live);
  const [sound, setSound] = useState(false);

  // The stream is attached when the frame first plays: at once for a live
  // frame, on the tap for a still one — a page of stills fetches no video.
  useEffect(() => {
    const video = ref.current;
    if (!started || !video) return;
    const detach = attachHls(video, tour.videoUrl);
    video.play().catch(() => {});
    return detach;
  }, [started, tour.videoUrl]);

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

  function toggle() {
    const video = ref.current;
    if (!video) return;
    if (sound) {
      video.muted = true;
      setSound(false);
      return;
    }
    video.muted = false;
    if (live) video.currentTime = 0;
    video.play().catch(() => {});
    setStarted(true);
    setSound(true);
    window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: id }));
  }

  // Once a still frame is playing, the browser's controls take over from the tap.
  const tappable = live || !started;
  return (
    <div className="frame">
      <video
        ref={ref}
        muted={live}
        loop={live}
        playsInline
        controls={!live && started}
        preload="none"
        webkit-playsinline="true"
        x5-playsinline="true"
        x5-video-player-type="h5-page"
        x5-video-player-fullscreen="false"
        poster={tour.posterUrl}
        // Resumed from its own controls, a still frame quiets the others as a tap would.
        onPlay={
          live
            ? undefined
            : () => window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: id }))
        }
      />
      {tappable ? (
        <button
          type="button"
          className="hit"
          onClick={toggle}
          aria-label={
            sound ? `Mute the ${tour.name} tour` : `Play the ${tour.name} tour with sound`
          }
        >
          {live ? null : <span className="play" aria-hidden="true" />}
          <span className="tag">
            <span>
              <b>{tour.name}</b>
              {tour.place}
            </span>
            {live ? <i>{sound ? 'Mute' : 'Play with sound'}</i> : null}
          </span>
        </button>
      ) : null}
    </div>
  );
}
