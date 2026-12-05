'use client';

/**
 * What a shared link opens on the web (phase336): the film and nothing else,
 * then the app.
 *
 * Owner on phase335, where a shared link opened the full web page:
 * "分享链接直接打开了web页面 不好 打开应该只有视频 然后想要看更多就go to or
 * download app". So the screen is the film, full height, playing — muted,
 * because a browser blocks autoplay with sound; the speaker turns the
 * narration on. Over its foot: what it is, and one button to the app. The
 * button goes to the App Store, which says Open when the app is installed and
 * Get when it is not; Safari's banner at the top does the same.
 *
 * No photo-credit line (phase336.4, owner: "去掉flim photo那一块"): the page
 * is the feed card's film, and the card carries none either. The credits are
 * on the full pages, `/c/<slug>` and `/city/<slug>`.
 *
 * phase593 (owner: 「做1234」): the button is counted and knows an Android phone
 * (`watchCta`); under it, what Percho is for in one line; and the film no
 * longer loops — it ends on a card with the same line, the button, the agent
 * and "Watch again".
 *
 * phase700: in WeChat on an iPhone (`cta.wechat`) the button cannot reach the
 * app — WeChat keeps every link in its own browser — so it points at WeChat's
 * ··· menu instead: Open in Safari, and the link opens the app on this place.
 */
import { attachHls } from '@/app/(public)/_components/feed/attach-hls';
import type { WatchCta } from '@/lib/share/app-links';
import { type ReactNode, useEffect, useRef, useState } from 'react';

export type WatchFilmProps = {
  /** "COMMUNITY" / "CITY", then where it is. */
  eyebrow: string;
  name: string;
  line: string | null;
  film: { url: string; poster: string | null } | null;
  cta: WatchCta;
  /**
   * Small print under the button — a shared HOME's listing brokerage, FMLS
   * number and the FMLS disclosures (`/watch/home/[id]`). Neighbourhood and
   * city films have none.
   */
  footnote?: ReactNode;
  /**
   * The agent whose Neighborhood Spotlight this is (phase439, `?agent=`), or
   * who shared Percho's film (phase558). `carded` — their account carries
   * their card — shows it under the title with one way to reach them;
   * otherwise one line names them after `credit` ("Shared by") and nothing
   * more (phase637).
   */
  agent?: {
    name: string;
    brokerage: string | null;
    phone: string | null;
    email: string;
    photoUrl: string | null;
    carded: boolean;
    credit: string;
  };
};

/** What Percho is for, in the owner's words. */
const VISION = 'Feel the neighborhood first, then find your home.';

export function WatchFilm({ eyebrow, name, line, film, cta, footnote, agent }: WatchFilmProps) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true);
  /**
   * The browser refused to start the film (phase336.1, owner: "链接视频没有自动
   * 播放"). The `autoplay muted` attributes are not enough on an iPhone in Low
   * Power Mode, nor in the in-app browsers chat apps open links in (WeChat's
   * among them), which all want a tap first. So the film is started
   * explicitly, and when that is refused the whole screen becomes one play
   * button — and since that tap IS the gesture, it plays with sound.
   */
  const [blocked, setBlocked] = useState(false);
  /** Paused by the viewer (phase336.3, owner: "不能暂停") — tap the film to toggle. */
  const [paused, setPaused] = useState(false);
  /** The film has played through: the end card is up. */
  const [ended, setEnded] = useState(false);
  /** The way out of WeChat is shown (phase700). */
  const [guide, setGuide] = useState(false);

  /**
   * The app button in WeChat (phase704, owner: 「改变这个button去直接打开safari
   * 然后open app 不要去app store」): hand this page to Safari with iOS's
   * `x-safari-https:` address, marked `open=app`. WeChat may refuse it — still
   * here after a moment, the pointer to its ··· menu shows instead.
   */
  const openApp = (e: { preventDefault: () => void }) => {
    if (!cta.wechat) return;
    e.preventDefault();
    const url = new URL(window.location.href);
    url.searchParams.set('open', 'app');
    window.location.href = `x-safari-${url.href}`;
    window.setTimeout(() => {
      if (document.visibilityState === 'visible') setGuide(true);
    }, 1500);
  };

  /**
   * Opened in Safari with `open=app` (from WeChat, above): ask iOS for the app
   * on this place. A link to this site from this site never leaves Safari, so
   * it goes by the app's own scheme — `percho:///watch/…`, which the app maps
   * like the universal link. Once only: the mark is taken off the address.
   */
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('open') !== 'app' || /MicroMessenger/i.test(navigator.userAgent))
      return;
    url.searchParams.delete('open');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    window.location.href = `percho://${url.pathname}${url.search}`;
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !film) return;
    // Bucket and assembled films are HLS manifests; an AI tour is a plain MP4.
    let detach = () => {};
    if (film.url.endsWith('.m3u8')) detach = attachHls(el, film.url, { hd: true });
    else el.src = film.url;
    el.muted = true;
    el.play().then(
      () => setBlocked(false),
      () => setBlocked(true),
    );
    return detach;
  }, [film]);

  const playWithSound = () => {
    const el = ref.current;
    if (!el) return;
    el.muted = false;
    setMuted(false);
    void el.play().then(
      () => setBlocked(false),
      () => {
        // Some browsers refuse even a tapped play with sound; try it silent.
        el.muted = true;
        setMuted(true);
        void el.play().then(
          () => setBlocked(false),
          () => {},
        );
      },
    );
  };

  /** A tap on the film: the first one after a refused autoplay plays with sound. */
  const togglePlay = () => {
    const el = ref.current;
    if (!el) return;
    if (blocked) return playWithSound();
    if (el.paused) void el.play().catch(() => {});
    else el.pause();
  };

  const watchAgain = () => {
    const el = ref.current;
    if (!el) return;
    setEnded(false);
    el.currentTime = 0;
    void el.play().catch(() => {});
  };

  const contactHref = agent?.carded
    ? agent.phone
      ? `tel:${agent.phone.replace(/[^\d+]/g, '')}`
      : `mailto:${agent.email}`
    : null;

  const toggleSound = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) return playWithSound();
    el.muted = !el.muted;
    setMuted(el.muted);
  };

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white">
      {film ? (
        <video
          ref={ref}
          autoPlay
          muted
          playsInline
          poster={film.poster ?? undefined}
          // Whatever started it, a film that is playing needs no play button.
          onPlaying={() => {
            setBlocked(false);
            setPaused(false);
          }}
          onPause={() => setPaused(true)}
          onEnded={() => setEnded(true)}
          // The whole film, from the top (phase336.3, owner: "左边被truncate了
          // 一部分"). A phone screen is far narrower than the film's 135:197,
          // so `cover` cut its sides — and the figures are drawn from the left
          // edge. Shown whole, it leaves black below, where the name and the
          // button sit; the figures end at 74.5% of its height, clear of them.
          className="absolute inset-0 h-full w-full object-contain object-top"
        />
      ) : null}

      {film ? (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={blocked || paused ? 'Play the film' : 'Pause the film'}
          className={`absolute inset-0 z-10 flex items-center justify-center ${
            blocked || paused ? 'bg-black/20' : ''
          }`}
        >
          {blocked || paused ? (
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/90 text-3xl text-ink">
              <span aria-hidden="true" className="ml-1.5">
                ▶
              </span>
            </span>
          ) : null}
        </button>
      ) : null}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-black/50 to-transparent" />
      <p className="pointer-events-none absolute left-4 top-3 z-20 flex items-center gap-2 font-semibold text-lg tracking-tight">
        {/* The app icon (`scripts/app-icon/icon.svg`), so the page and the
            App Store listing the button opens are seen to be the same thing. */}
        <svg viewBox="0 0 1024 1024" aria-hidden="true" className="h-7 w-7 rounded-[7px]">
          <rect width="1024" height="1024" fill="#0E6B57" />
          <polyline
            points="150,830 512,550 874,830"
            fill="none"
            stroke="#F7F5F0"
            strokeWidth="78"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g transform="translate(534 536) scale(1.3)">
            <path
              d="M222 -206 L156 -232 C140 -268 98 -288 58 -280 C6 -270 -52 -232 -104 -168 L-286 -44 L-262 -8 L-96 -66 C-60 -18 4 0 62 -10 C128 -22 170 -82 170 -150 C170 -168 164 -182 156 -188 Z"
              fill="#F0A94B"
            />
            <circle cx="108" cy="-226" r="13" fill="#083F33" />
          </g>
        </svg>
        Percho
      </p>
      {film ? (
        <button
          type="button"
          onClick={toggleSound}
          aria-label={muted ? 'Turn sound on' : 'Mute'}
          className="absolute right-4 top-3 z-20 rounded-full bg-white/90 px-3 py-1.5 font-medium text-ink text-xs"
        >
          {muted ? 'Sound on' : 'Mute'}
        </button>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/70 to-transparent px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-24">
        <p className="font-medium text-white/70 text-xs uppercase tracking-[0.14em]">{eyebrow}</p>
        <h1 className="mt-1 font-semibold text-3xl tracking-tight">{name}</h1>
        {line ? <p className="mt-1 text-sm text-white/85 leading-snug">{line}</p> : null}
        {agent && !agent.carded ? (
          <p className="mt-2 text-sm text-white/85">
            {agent.credit} <span className="font-semibold text-white">{agent.name}</span>
            {agent.brokerage ? ` · ${agent.brokerage}` : ''}
          </p>
        ) : null}
        {agent?.carded ? (
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-white/15 p-2.5">
            {agent.photoUrl ? (
              <img
                src={agent.photoUrl}
                alt=""
                className="h-11 w-11 shrink-0 rounded-full border border-white/80 object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/80 font-semibold text-ink text-sm">
                {agent.name
                  .split(/\s+/)
                  .map((w) => w[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            )}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block font-semibold text-sm">{agent.name}</span>
              <span className="block text-white/80 text-xs">
                {[agent.brokerage, agent.phone].filter(Boolean).join(' · ')}
              </span>
            </span>
            <a
              href={contactHref ?? undefined}
              className="shrink-0 rounded-full bg-white px-3.5 py-1.5 font-semibold text-ink text-xs"
            >
              Contact
            </a>
          </div>
        ) : null}
        <a
          href={cta.href}
          onClick={openApp}
          className="mt-4 block rounded-full bg-white py-3 text-center font-semibold text-ink"
        >
          {cta.label}
        </a>
        {footnote ? <div className="mt-3">{footnote}</div> : null}
      </div>

      {ended ? (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/85 px-8 text-center">
          <p className="font-medium text-white/70 text-xs uppercase tracking-[0.14em]">{name}</p>
          <p className="mt-3 font-semibold text-2xl leading-tight tracking-tight">{VISION}</p>
          <a
            href={cta.href}
            onClick={openApp}
            className="mt-7 block w-full max-w-xs rounded-full bg-white py-3 font-semibold text-ink"
          >
            {cta.label}
          </a>
          <p className="mt-2 text-white/70 text-xs">{cta.note}</p>
          {agent && contactHref ? (
            <a
              href={contactHref}
              className="mt-3 block w-full max-w-xs rounded-full border border-white/60 py-3 font-semibold"
            >
              Contact {agent.name}
            </a>
          ) : null}
          <button
            type="button"
            onClick={watchAgain}
            className="mt-5 text-sm text-white/80 underline"
          >
            Watch again
          </button>
        </div>
      ) : null}

      {guide ? (
        // WeChat's ··· sits in its own bar just above the page's top right.
        <button
          type="button"
          onClick={() => setGuide(false)}
          aria-label="Close"
          className="absolute inset-0 z-40 flex flex-col items-end bg-black/85 px-6 pt-2 text-right"
        >
          <span aria-hidden="true" className="mr-1 text-5xl leading-none">
            ↗
          </span>
          <span className="mt-4 font-semibold text-2xl leading-snug tracking-tight">
            Tap ··· at the top right,
            <br />
            then Open in Safari
          </span>
          <span className="mt-3 max-w-xs text-sm text-white/80 leading-snug">
            With the Percho app on this phone, {name} opens right in the app.
          </span>
        </button>
      ) : null}
    </div>
  );
}
