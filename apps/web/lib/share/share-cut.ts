/**
 * The share cut (phase598) — the file an agent posts where a link cannot go.
 *
 * Owner 2026-12-03, on the first film shared as a file: 「share video是个裸
 * video 有没有办法加上percho的logo和名字」, then 「左上角不加percho.co 我们的
 * 目的是让人看到价值然后explore more by downloading the app, 要说点话」 and
 * 「不要用网页 都做」. So the film is re-cut for sharing: the app icon and
 * "Percho" at the upper left for its whole length, and a closing card — the
 * vision line and how to get the app: its name to search for, no web address.
 * The card carries a QR code and no agent (phase599, 「最后一页可以给二维码
 * 不用加agent名字」), so a film has one cut whoever shares it.
 *
 * One cut per film, made on the render Mac by
 * `scripts/admin/run-share-cuts.ts` when it is first asked for. This file is
 * the pure half: the two drawings (HTML, shot by headless Chrome), the ffmpeg
 * arguments, and what the app is told while it waits.
 */

/** The closing card's length — long enough to point a second phone at the code. */
export const END_CARD_S = 4.5;

/**
 * The cut's design. A row drawn to another version is asked for again, so
 * bump it when the mark or the card changes.
 */
export const CUT_VERSION = '2';

/** What the card's QR code opens: the counted link to the App Store (`/app?s=`, phase586). */
export const CUT_QR_URL = 'https://www.percho.co/app?s=video';

/** A wait this long means the render Mac is not answering; the film goes out as it is. */
export const GIVE_UP_S = 100;

/**
 * The most a cut is let weigh. Storage turns away an upload over 50 MB
 * whatever the bucket's own limit says, and a cut it turns away is a failed
 * cut — the agent is handed the film without its mark or card (phase604: the
 * two-minute city films, Suwanee and Alpharetta). This leaves room under it.
 */
export const CUT_MAX_BYTES = 44_000_000;

const AUDIO_KBPS = 128;

/** The picture's bitrate ceiling (kbit/s) that keeps a film this long under CUT_MAX_BYTES; 6 Mbit/s at most. */
export function cutVideoKbps(durationS: number): number {
  const all = (CUT_MAX_BYTES * 8) / 1000 / (durationS + END_CARD_S);
  return Math.min(6000, Math.floor(all - AUDIO_KBPS));
}

const GREEN = '#0E4534';
const INK = '#111111';
const INK2 = '#5E5E5E';

/** The app icon (`scripts/app-icon/icon.svg`), inline. */
const ICON = `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"><rect width="1024" height="1024" fill="#0E6B57"/><polyline points="150,830 512,550 874,830" fill="none" stroke="#F7F5F0" stroke-width="78" stroke-linecap="round" stroke-linejoin="round"/><g transform="translate(534 536) scale(1.3)"><path d="M222 -206 L156 -232 C140 -268 98 -288 58 -280 C6 -270 -52 -232 -104 -168 L-286 -44 L-262 -8 L-96 -66 C-60 -18 4 0 62 -10 C128 -22 170 -82 170 -150 C170 -168 164 -182 156 -188 Z" fill="#F0A94B"/><circle cx="108" cy="-226" r="13" fill="#083F33"/></g></svg>`;

export type Frame = { width: number; height: number };

/**
 * What Instagram and Rednote cut off each side when they fit the film to
 * 9:16, in the film's own pixels. Everything drawn stays inside it.
 */
export function sideCrop({ width, height }: Frame): number {
  return Math.max(0, Math.round((width - (height * 9) / 16) / 2));
}

/** A page the size of the frame; `u` is one hundredth of the width left after the crop. */
function page(frame: Frame, background: string, body: string): string {
  const crop = sideCrop(frame);
  const u = (frame.width - crop * 2) / 100;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:${frame.width}px;height:${frame.height}px;background:${background};overflow:hidden}
body{font-family:-apple-system,"SF Pro Text","Helvetica Neue",Helvetica,Arial,sans-serif;--u:${u}px;--crop:${crop}px}
.icon{display:block;border-radius:22%;overflow:hidden}.icon svg,.qr svg{display:block;width:100%;height:100%}
</style></head><body>${body}</body></html>`;
}

/** The mark over the film: the icon and the name, upper left. Transparent elsewhere. */
export function markHtml(frame: Frame): string {
  return page(
    frame,
    'transparent',
    `<div style="position:absolute;left:0;right:0;top:0;height:calc(var(--u)*26);background:linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,0))"></div>
<div style="position:absolute;left:calc(var(--crop) + var(--u)*4.5);top:calc(var(--u)*5);display:flex;align-items:center;gap:calc(var(--u)*2.2)">
<div class="icon" style="width:calc(var(--u)*10);height:calc(var(--u)*10)">${ICON}</div>
<div style="color:#fff;font-size:calc(var(--u)*5.6);font-weight:700;letter-spacing:-.01em;text-shadow:0 1px 6px rgba(0,0,0,.45)">Percho</div>
</div>`,
  );
}

/**
 * The closing card: what Percho is for and how to get it. `qrSvg` is the code
 * for CUT_QR_URL as an `<svg>` (the job draws it; this file stays free of the
 * library).
 */
export function endCardHtml(frame: Frame, qrSvg: string): string {
  return page(
    frame,
    '#FFFFFF',
    `<div style="position:absolute;inset:0 calc(var(--crop) + var(--u)*9);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
<div class="icon" style="width:calc(var(--u)*20);height:calc(var(--u)*20)">${ICON}</div>
<div style="margin-top:calc(var(--u)*3.5);font-size:calc(var(--u)*10);font-weight:700;letter-spacing:-.02em;color:${GREEN}">Percho</div>
<div style="margin-top:calc(var(--u)*5);font-size:calc(var(--u)*6.2);line-height:1.3;font-weight:600;color:${INK}">Feel the neighborhood first, then find your home.</div>
<div class="qr" style="margin-top:calc(var(--u)*8);width:calc(var(--u)*34);height:calc(var(--u)*34)">${qrSvg}</div>
<div style="margin-top:calc(var(--u)*5);font-size:calc(var(--u)*5);font-weight:700;color:${GREEN}">Free on the App Store</div>
<div style="margin-top:calc(var(--u)*1.5);font-size:calc(var(--u)*4.4);color:${INK2}">Scan, or search &ldquo;Percho&rdquo;</div>
</div>`,
  );
}

/**
 * ffmpeg: the film under the mark, then the closing card (faded in, silent).
 * Inputs in order: the film, the mark (PNG, frame-sized), the card (PNG).
 */
export function cutArgs(o: {
  film: string;
  mark: string;
  card: string;
  out: string;
  fps: number;
  /** A film without sound gets silence, so the card's has something to follow. */
  hasAudio: boolean;
  durationS: number;
}): string[] {
  const silence = (t: number) => [
    '-f',
    'lavfi',
    '-t',
    String(t),
    '-i',
    'anullsrc=r=48000:cl=stereo',
  ];
  const sound = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
  const kbps = cutVideoKbps(o.durationS);
  return [
    '-y',
    ...['-i', o.film, '-i', o.mark],
    ...['-loop', '1', '-framerate', String(o.fps), '-t', String(END_CARD_S), '-i', o.card],
    ...silence(END_CARD_S),
    ...(o.hasAudio ? [] : silence(o.durationS)),
    '-filter_complex',
    [
      `[0:v][1:v]overlay=0:0,fps=${o.fps},format=yuv420p,setsar=1[v0]`,
      `[2:v]fps=${o.fps},format=yuv420p,setsar=1,fade=t=in:st=0:d=0.4:color=white[v1]`,
      `[${o.hasAudio ? '0:a' : '4:a'}]${sound}[a0]`,
      `[3:a]${sound}[a1]`,
      '[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]',
    ].join(';'),
    ...['-map', '[v]', '-map', '[a]'],
    ...[
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-maxrate',
      `${kbps}k`,
      '-bufsize',
      `${kbps * 2}k`,
    ],
    ...['-c:a', 'aac', '-b:a', `${AUDIO_KBPS}k`, '-movflags', '+faststart'],
    o.out,
  ];
}

/** Where a cut is kept (`ai-videos`, public): one per film. */
export const cutPath = (filmUid: string) => `share-cuts/${filmUid}.mp4`;

export type CutRow = {
  status: 'requested' | 'ready' | 'failed';
  url: string | null;
  requested_at: string;
};

/**
 * What the app is told about a cut it asked for. `bare` — the film without
 * its mark — is the answer when the cut failed or the render Mac has not
 * answered in GIVE_UP_S: an agent standing in a kitchen still gets a video.
 */
export function cutAnswer(
  row: CutRow,
  now: Date,
): { kind: 'ready'; url: string } | { kind: 'wait'; percent: number } | { kind: 'bare' } {
  if (row.status === 'ready' && row.url) return { kind: 'ready', url: row.url };
  if (row.status === 'failed') return { kind: 'bare' };
  const waited = (now.getTime() - new Date(row.requested_at).getTime()) / 1000;
  if (waited > GIVE_UP_S) return { kind: 'bare' };
  // A cut takes about a minute; the figure is the wait, not a measurement.
  return { kind: 'wait', percent: Math.max(1, Math.min(95, Math.round((waited / 60) * 95))) };
}
