'use client';

/**
 * The tour, played in the card where the cover was; the tap that opened it
 * lets it play with sound.
 *
 * Its subtitles are in the page's language (phase1133; owner, 2026-12-22:
 * 「切换以后要把对应字幕加到视频里」) — the narrator stays in English. They are the
 * app's own lines, drawn over the film in the app's face and clear of the
 * player's controls. At full screen the phone shows the video alone, and what
 * the page drew over it is gone; so the same lines are cues of a text track,
 * which the player itself then shows. The track also tells the page which line
 * is spoken, to the instant, and a language chosen while the film plays only
 * changes the words.
 */
import { attachHls } from '@/app/_components/attach-hls';
import type { FilmLines } from '@/lib/lang/served';
import type { Lang } from '@percho/shared/lang';
import { useEffect, useRef, useState } from 'react';

/** The app's display serif; Chinese and Korean are set in the phone's own face, as in the app. */
const SERIF = 'ui-serif, "New York", Georgia, serif';

export function Film({
  url,
  poster,
  subtitles,
  lang,
  onStart,
  onReach,
}: {
  url: string;
  poster: string;
  /** In the page's language; empty when the film has none. */
  subtitles: FilmLines;
  lang: Lang;
  onStart: () => void;
  /** A quarter, a half and nine tenths of the tour reached, each told once (phase1063). */
  onReach: (pct: 25 | 50 | 90) => void;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const track = useRef<TextTrack | null>(null);
  const started = useRef(false);
  const reached = useRef(0);
  const [line, setLine] = useState('');

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const teardown = attachHls(video, url, { hd: true });
    void video.play().catch(() => {});
    return teardown;
  }, [url]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    track.current ??= video.addTextTrack('subtitles', 'Percho');
    const words = track.current;
    words.mode = 'hidden';
    // `showing` is the player's to draw — at full screen, or chosen in its own
    // menu; the page then draws nothing over it.
    const spoken = () => {
      const cue = words.mode === 'showing' ? undefined : words.activeCues?.[0];
      setLine(cue instanceof VTTCue ? cue.text : '');
    };
    // The lines are in fractions of the film: they need its length first.
    const lay = () => {
      for (const cue of [...(words.cues ?? [])]) words.removeCue(cue);
      if (!(video.duration > 0) || !Number.isFinite(video.duration)) return;
      for (const [from, to, text] of subtitles) {
        words.addCue(new VTTCue(from * video.duration, to * video.duration, text));
      }
      spoken();
    };
    const show = (whole: boolean) => {
      words.mode = whole ? 'showing' : 'hidden';
      spoken();
    };
    const onWhole = () => show(document.fullscreenElement === video);
    const onPhoneWhole = () => show(true);
    const onPhoneBack = () => show(false);
    lay();
    video.addEventListener('durationchange', lay);
    words.addEventListener('cuechange', spoken);
    video.textTracks.addEventListener('change', spoken);
    document.addEventListener('fullscreenchange', onWhole);
    // The iPhone's own full screen, which tells the video and not the document.
    video.addEventListener('webkitbeginfullscreen', onPhoneWhole);
    video.addEventListener('webkitendfullscreen', onPhoneBack);
    return () => {
      video.removeEventListener('durationchange', lay);
      words.removeEventListener('cuechange', spoken);
      video.textTracks.removeEventListener('change', spoken);
      document.removeEventListener('fullscreenchange', onWhole);
      video.removeEventListener('webkitbeginfullscreen', onPhoneWhole);
      video.removeEventListener('webkitendfullscreen', onPhoneBack);
    };
  }, [subtitles]);

  return (
    <div className="relative" style={{ containerType: 'inline-size' }}>
      {/* biome-ignore lint/a11y/useMediaCaption: its captions are a track the effect above adds. */}
      <video
        ref={ref}
        poster={poster}
        controls
        playsInline
        onPlay={() => {
          if (started.current) return;
          started.current = true;
          onStart();
        }}
        onTimeUpdate={(e) => {
          const { currentTime, duration } = e.currentTarget;
          if (!(duration > 0)) return;
          for (const pct of [25, 50, 90] as const) {
            if (pct > reached.current && currentTime / duration >= pct / 100) {
              reached.current = pct;
              onReach(pct);
            }
          }
        }}
        className="block aspect-[1080/1576] max-h-[85dvh] w-full bg-black object-cover"
      />
      {/* The app's scrim under the line, for a bright picture. */}
      {line ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/55 to-transparent" />
      ) : null}
      {line ? (
        <p
          className="pointer-events-none absolute right-4 bottom-[76px] left-4 font-semibold text-white"
          style={{
            fontFamily: lang === 'zh' || lang === 'ko' ? undefined : SERIF,
            fontSize: 'clamp(16px, 4.8cqw, 22px)',
            lineHeight: 1.35,
            textShadow: '0 1px 3px rgba(0,0,0,.85), 0 0 14px rgba(0,0,0,.45)',
          }}
        >
          {line}
        </p>
      ) : null}
    </div>
  );
}
