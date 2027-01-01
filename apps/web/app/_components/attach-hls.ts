import Hls, { type Fragment } from 'hls.js';

/**
 * Point a `<video>` at an HLS stream and return the teardown for the effect
 * that called it. Native HLS where the browser has it (Safari, iOS, Chrome
 * since its version 142), hls.js where it has Media Source Extensions, and a
 * plain `src` as the last resort.
 *
 * `hd` is for the players that are the page (a shared film, a client's picks):
 * sharp from the first frame (phase1634; owner, 2026-12-31: 「视频上来就有一点
 * 模糊 … 一开始就能用高清的来播放」). A browser's own player starts on a low
 * rung and climbs, 240 or 480 wide for the first four to ten seconds, and
 * cannot be told otherwise. hls.js can, so there it goes first; it runs on an
 * iPhone too since iOS 17.1, in a chat app's own browser as well.
 *
 * Written four times before this (VideoCard, CommunityVideoFeed and the two
 * carousels), each with its own `hlsRef` torn down at the top of the effect
 * and again in its cleanup. React already runs the previous cleanup before the
 * next effect, so the returned function is the only teardown needed.
 */
export function attachHls(video: HTMLVideoElement, src: string, { hd = false } = {}): () => void {
  if (hd && Hls.isSupported()) return attachSharp(video, src);
  if (video.canPlayType('application/vnd.apple.mpegurl') || !Hls.isSupported()) {
    video.src = src;
    return () => {};
  }
  const hls = new Hls({ maxBufferLength: 20 });
  hls.loadSource(src);
  hls.attachMedia(video);
  return () => hls.destroy();
}

/** The line's speed until a film's first piece has been timed, bits a second: enough for the top rung. */
const ASSUMED = 20_000_000;
/** A first piece that would keep the viewer longer than this is asked for again, smaller. */
const LONGEST_WAIT_S = 3;

/** `piece` is the film's first four seconds, from when they are asked for. */
type Film = { hls: Hls; piece?: Fragment };

/** Opened before they were asked for, by address. */
const ahead = new Map<string, Film>();

/** Have a film's opening here before its tap: the first frame and the first four seconds, 1–2 MB. */
export function fetchAhead(src: string): void {
  if (!Hls.isSupported() || ahead.has(src)) return;
  new Image().src = openingFrame(src);
  ahead.set(src, openFilm(src));
}

/**
 * A Stream film's first frame at the film's own size, to stand where it will
 * play: the picture does not change, nor sharpen, when it starts.
 */
export function openingFrame(src: string): string {
  return src.replace('/manifest/video.m3u8', '/thumbnails/thumbnail.jpg?time=0s&height=1576');
}

/** The highest rung a line carries; `peaks` are the rungs' bits a second, lowest first. */
export function rungFor(peaks: readonly number[], bps: number): number {
  return Math.max(
    0,
    peaks.findLastIndex((peak) => peak <= bps),
  );
}

function openFilm(src: string, bps = ASSUMED): Film {
  const hls = new Hls({
    maxBufferLength: 20,
    maxMaxBufferLength: 30,
    // Before it has a <video>: see `fetchAhead`.
    startFragPrefetch: true,
    testBandwidth: false,
    abrEwmaDefaultEstimate: bps,
    // Back to the top rung (7 Mbps at its peak) on a line of 10; the default asks for 10.5.
    abrBandWidthUpFactor: 0.9,
  });
  const film: Film = { hls };
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    hls.startLevel = rungFor(
      hls.levels.map((l) => l.maxBitrate),
      bps,
    );
  });
  hls.on(Hls.Events.FRAG_LOADING, (_, { frag }) => {
    if (frag.type === 'main' && frag.sn !== 'initSegment') film.piece ??= frag;
  });
  // What a browser's own player does by itself: go on when the line is back.
  let again = 0;
  let mended = false;
  hls.on(Hls.Events.ERROR, (_, { fatal, type, response }) => {
    if (!fatal) return;
    // With a status it was answered (a 404): asking again changes nothing.
    if (type === Hls.ErrorTypes.NETWORK_ERROR && !response?.code) {
      window.clearTimeout(again);
      again = window.setTimeout(() => hls.startLoad(), 3000);
    } else if (type === Hls.ErrorTypes.MEDIA_ERROR && !mended) {
      mended = true;
      hls.recoverMediaError();
    }
  });
  hls.on(Hls.Events.DESTROYING, () => window.clearTimeout(again));
  hls.loadSource(src);
  return film;
}

function attachSharp(video: HTMLVideoElement, src: string): () => void {
  let film = ahead.get(src) ?? openFilm(src);
  ahead.delete(src);
  film.hls.attachMedia(video);
  // A slow line: one second into the first piece says how long the rest takes.
  const slow = window.setInterval(() => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return window.clearInterval(slow);
    const stats = film.piece?.stats;
    const ms = stats ? performance.now() - stats.loading.start : 0;
    if (!stats || ms < 1000) return;
    window.clearInterval(slow);
    const bps = (stats.loaded * 8000) / ms;
    if (stats.loaded > 0 && ((stats.total - stats.loaded) * 8) / bps < LONGEST_WAIT_S) return;
    // Opened anew: hls.js does not take a change of rung before anything has played.
    const wanted = !video.paused;
    film.hls.destroy();
    film = openFilm(src, bps);
    film.hls.attachMedia(video);
    if (wanted) void video.play().catch(() => {});
  }, 250);
  return () => {
    window.clearInterval(slow);
    film.hls.destroy();
  };
}
