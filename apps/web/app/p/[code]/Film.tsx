'use client';

/**
 * The tour, played in the card where the cover was; the tap that opened it
 * lets it play with sound.
 *
 * Its subtitles are in the page's language (phase1134) — the narrator stays in
 * English. They are the app's own words, in the app's face, laid again to the
 * full width of the film (phase1135; owner, 2026-12-22: 「字幕要占满一行 分享的链接里
 * 没有右侧的button啥的 所以不用担心overlap」): the type is measured here, for it is
 * New York on an iPhone and Georgia elsewhere. They stand low on the film, just
 * over an iPhone's progress bar (phase1627; owner, 2026-12-31: 「再往下一点 但不要
 * 遮挡住底下那个 Progress Bar」); other players keep a row of buttons over theirs,
 * and the line makes way while it is up. At full screen the phone shows the video alone, and what the page
 * drew over it is gone; so the same lines are cues of a text track, which the
 * player itself then shows. The track also tells the page which line is spoken,
 * to the instant.
 */
import { attachHls } from '@/app/_components/attach-hls';
import type { Lang } from '@percho/shared/lang';
import { type SpokenLine, fillLines } from '@percho/shared/subtitle-lines';
import { useEffect, useRef, useState } from 'react';

/** The app's display serif; Chinese and Korean are set in the phone's own face, as in the app. */
const SERIF = 'ui-serif, "New York", Georgia, serif';
const SANS = 'system-ui, -apple-system, sans-serif';
const faceOf = (lang: Lang) => (lang === 'zh' || lang === 'ko' ? SANS : SERIF);

/** The type and the margin beside it, in hundredths of the film's width, so a line holds the same on any screen. */
const SIZE = 4.7;
const MARGIN = 3.6;

/** The line's height over the film's foot, in pixels: at rest, and over a row of buttons. */
const LOW = 44;
const OVER_BUTTONS = 76;
/** A player puts its buttons away this long after the pointer last moved. */
const BUTTONS_MS = 3000;

/** The film's lines, each as long as the film is wide. */
function layLines(sentences: readonly SpokenLine[][], lang: Lang): SpokenLine[] {
  const pen = document.createElement('canvas').getContext('2d');
  if (!pen) return sentences.flat();
  pen.font = `600 100px ${faceOf(lang)}`;
  // A hair under: the canvas and the page round a letter differently.
  const max = ((100 - 2 * MARGIN) / SIZE) * 100 * 0.985;
  return sentences.flatMap((s) =>
    fillLines(s, (text) => pen.measureText(text).width, max, lang === 'en'),
  );
}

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
  /** In the page's language, a list for each sentence; empty when the film has none. */
  subtitles: SpokenLine[][];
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
  const [buttons, setButtons] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const teardown = attachHls(video, url, { hd: true });
    void video.play().catch(() => {});
    return teardown;
  }, [url]);

  useEffect(() => {
    const video = ref.current;
    // An iPhone's bar is under the line as it is.
    if (!video || CSS.supports('-webkit-touch-callout', 'none')) return;
    let away = 0;
    const down = () => {
      if (!video.paused) setButtons(false);
    };
    const up = () => {
      setButtons(true);
      window.clearTimeout(away);
      away = window.setTimeout(down, BUTTONS_MS);
    };
    const on = ['pointermove', 'pointerdown', 'play', 'pause'] as const;
    for (const e of on) video.addEventListener(e, up);
    video.addEventListener('pointerleave', down);
    return () => {
      window.clearTimeout(away);
      for (const e of on) video.removeEventListener(e, up);
      video.removeEventListener('pointerleave', down);
    };
  }, []);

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
    const lines = layLines(subtitles, lang);
    // They are in fractions of the film: they need its length first.
    const lay = () => {
      for (const cue of [...(words.cues ?? [])]) words.removeCue(cue);
      if (!(video.duration > 0) || !Number.isFinite(video.duration)) return;
      for (const [from, to, text] of lines) {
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
  }, [subtitles, lang]);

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
          className="pointer-events-none absolute font-semibold text-white transition-[bottom] duration-200"
          style={{
            bottom: buttons ? OVER_BUTTONS : LOW,
            left: `${MARGIN}cqw`,
            right: `${MARGIN}cqw`,
            fontFamily: faceOf(lang),
            fontSize: `${SIZE}cqw`,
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
