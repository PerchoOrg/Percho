'use client';

/**
 * The ways from a Community Picks page into the app (phase1636). Owner,
 * 2026-12-31: 「打开网页之后 如果你已经有 App 了 能不能进行一个 block 的 prompt 让他去
 * open the App」, 「他还是可以去 skip … 右上角可以有别的地方可以让他去 download 这个
 * app」. It takes back 「先别急着让人下载app」 (phase1063.7) for these three places:
 * the sheet over a list just opened, the button at the top right once it has
 * been passed by, and the offer after the shortlist has gone.
 *
 * One button (phase1643; owner: 「需要两个吗 直接说打开app行不 然后如果没有app就自动
 * 转到app store」): the app where it is on the phone, else the App Store
 * (`openOrStore`). In a chat app's browser a link never leaves it: the page is
 * handed to Safari first (`x-safari-https:`, as a shared film's is, phase704),
 * which goes on from there; where that is refused it points at the ··· menu.
 *
 * `me` on those addresses is this browser's id: Safari, and the app, then open
 * the same person's list. It is on the address only for the way over — a link
 * copied from the page must not hand on whose it is.
 */
import { type PhoneBrowser, phoneBrowser } from '@/lib/share/phone';
import { useEffect, useState } from 'react';
import type { Words } from './words';

const GREEN = '#0E4534';
/** Still here this long after a way out was asked for: it was refused. */
const REFUSED_MS = 1500;

/** Long enough for Safari to ask whether to open the app. */
const ASKED_MS = 800;

/**
 * The app by its own scheme, for a link to this site from this site never
 * leaves Safari; the store where the app is not on the phone.
 *
 * As Safari has it (iOS 26, tried both ways): with the app it asks "Open in
 * Percho?", and the page is without focus while it does. Without it, nothing
 * happens, except under a tap, when it says the address is invalid. So the
 * app is asked for from a message, which Safari does not count as the tap.
 */
function openOrStore(app: string, store: string) {
  const later = new MessageChannel();
  later.port1.onmessage = () => {
    window.location.href = app;
    window.setTimeout(() => {
      if (document.visibilityState === 'visible' && document.hasFocus())
        window.location.href = store;
    }, ASKED_MS);
  };
  later.port2.postMessage(null);
}

/** This page's address with whose it is on it. */
function handOver(me: string | undefined, open: boolean): URL {
  const url = new URL(window.location.pathname, window.location.origin);
  if (me) url.searchParams.set('me', me);
  if (open) url.searchParams.set('open', 'app');
  return url;
}

const storeAddress = (source: string) => `${window.location.origin}/app?s=${source}`;

/** The address as people copy it. */
const plainAddress = () => window.history.replaceState(null, '', window.location.pathname);

export type Door = {
  /** The app, or the store for somebody without it. */
  open: () => void;
  get: () => void;
  /** The ··· menu is being pointed at. */
  guide: boolean;
  closeGuide: () => void;
};

export function useDoor(
  phone: PhoneBrowser,
  browser: () => string | undefined,
  /** The store link's own name, counted (`/app?s=`). */
  source = 'picks',
): Door {
  const [guide, setGuide] = useState(false);

  // Arrived in Safari from a chat app, asking for the app.
  useEffect(() => {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get('open') === 'app';
    const me = url.searchParams.get('me');
    if (!asked && !me) return;
    plainAddress();
    if (asked && phoneBrowser(navigator.userAgent, navigator.maxTouchPoints) === 'safari')
      openOrStore(`percho://${url.pathname}${me ? `?me=${me}` : ''}`, storeAddress(source));
  }, [source]);

  const leave = (to: string, back: URL) => {
    window.location.href = to;
    window.setTimeout(() => {
      if (document.visibilityState !== 'visible') return;
      // "Open in Safari" opens the address the page has now.
      window.history.replaceState(null, '', `${back.pathname}${back.search}`);
      setGuide(true);
    }, REFUSED_MS);
  };
  return {
    open: () => {
      const url = handOver(browser(), true);
      if (phone === 'inapp') return leave(`x-safari-${url.href}`, url);
      url.searchParams.delete('open');
      openOrStore(`percho://${url.pathname}${url.search}`, storeAddress(source));
    },
    get: () => {
      const store = storeAddress(source);
      if (phone === 'inapp') return leave(`x-safari-${store}`, handOver(browser(), false));
      window.location.href = store;
    },
    guide,
    closeGuide: () => {
      plainAddress();
      setGuide(false);
    },
  };
}

const WIDE = 'flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-[17px]';

/** Over the list until the app is opened, or passed by to go on here. */
export function AppSheet({
  w,
  agentFirst,
  communities,
  cities,
  door,
  onSkip,
}: {
  w: Words;
  agentFirst: string;
  communities: number;
  cities: number;
  door: Door;
  onSkip: () => void;
}) {
  return (
    <Sheet label={w.sentYou(agentFirst, communities, cities)}>
      <h2 className="text-[22px] font-bold leading-tight [text-wrap:balance]">
        {w.sentYou(agentFirst, communities, cities)}
      </h2>
      <p className="mt-2 text-[16px] leading-[1.45] text-[#5E5E5E]">{w.openLine(agentFirst)}</p>
      <button
        type="button"
        onClick={door.open}
        className={`${WIDE} mt-5 font-semibold text-white`}
        style={{ background: GREEN }}
      >
        {w.openApp}
      </button>
      <button
        type="button"
        onClick={onSkip}
        className={`${WIDE} mt-1 font-semibold`}
        style={{ color: GREEN }}
      >
        {w.onWeb}
      </button>
    </Sheet>
  );
}

/** Where the ··· menu is, in a chat app that keeps the page to itself. */
export function DotsGuide({ w, onSkip }: { w: Words; onSkip: () => void }) {
  return (
    <dialog
      open
      aria-label={w.tapDots}
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none flex-col items-end bg-black/85 p-5 text-right text-white"
    >
      <svg
        viewBox="0 0 48 64"
        className="mr-2 h-16 w-12"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 60C8 32 20 16 40 6" />
        <path d="M24 5l16 1-3 16" />
      </svg>
      <p className="mt-3 max-w-[300px] text-[24px] font-bold leading-[1.25]">{w.tapDots}</p>
      <p className="mt-2 max-w-[300px] text-[17px] text-white/80">{w.opensHere}</p>
      <button
        type="button"
        onClick={onSkip}
        className="mt-auto mb-6 w-full rounded-2xl border-[1.5px] border-white/70 py-3.5 text-[17px] font-semibold"
      >
        {w.onWeb}
      </button>
    </dialog>
  );
}

/** A sheet over the page: the page is there behind it, and waits. */
export function Sheet({ label, children }: { label: string; children: React.ReactNode }) {
  useEffect(() => {
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = was;
    };
  }, []);
  return (
    <dialog
      open
      aria-modal="true"
      aria-label={label}
      className="fixed inset-0 z-40 m-0 flex h-full max-h-none w-full max-w-none flex-col justify-end bg-black/50 p-0 text-[#111]"
    >
      <div className="mx-auto max-h-[88dvh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl bg-white px-5 pt-6 pb-[max(20px,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </dialog>
  );
}
