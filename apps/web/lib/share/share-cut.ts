/**
 * The share cut (phase598) — the file an agent posts where a link cannot go.
 *
 * Owner 2026-12-03, on the first film shared as a file: 「share video是个裸
 * video 有没有办法加上percho的logo和名字」, then 「左上角不加percho.co 我们的
 * 目的是让人看到价值然后explore more by downloading the app, 要说点话」 and
 * 「不要用网页 都做」. So the film is re-cut for sharing: the app icon and
 * "Percho" over it for its whole length (`markHtml`), and a closing card — the
 * vision line and how to get the app: its name to search for, no web address.
 * The card carries a QR code (phase599).
 *
 * phase624 (owner 2026-12-03: every agent may share the file; what is paid
 * for is the agent's contact on it): the film's own closing seconds — the
 * place's name, or a Spotlight's agent card — are cut off and ONE page ends
 * the file: the place, then whoever shared it when their account carries the
 * card, then Percho. So a film has one cut for everyone, and one more for
 * each agent whose card goes on it. A cut that cannot be had is never
 * replaced by the film without its mark; the app is told to try later.
 *
 * phase637: a cut is made in two parts, so that an agent whose card goes on
 * it does not wait half a minute for their first share of a film — the film
 * under the mark and its sound, once per film and kept on the render Mac
 * (`bodyArgs`, `soundArgs`); and the closing page (`tailArgs`), joined to it
 * without re-encoding (`joinArgs`). The cut everyone shares is unchanged:
 * Percho alone on its closing page (owner: 「免费只有percho 付费有agent card」).
 *
 * Made on the render Mac by `scripts/admin/run-share-cuts.ts`. This file is
 * the pure half: the two drawings (HTML, shot by headless Chrome), the ffmpeg
 * arguments, and what the app is told while it waits.
 */

/** The closing card's length — long enough to read a name and point a second phone at the code. */
export const END_CARD_S = 5;

/**
 * The cut's design. A row drawn to another version is asked for again, so
 * bump it when the mark or the card changes.
 */
export const CUT_VERSION = '10';

/**
 * What the card's QR code opens: the counted link to the App Store (`/app?s=`,
 * phase586) — `video`, or `video-<agent>` on a cut that carries an agent's
 * card, so their scans are told apart on `/admin/usage`.
 */
export const cutQrUrl = (agentSlug?: string | null) =>
  `https://www.percho.co/app?s=${agentSlug ? `video-${agentSlug}`.slice(0, 40) : 'video'}`;

/** Who is named on the closing card, between the place and Percho. */
export type CutSharer = {
  /** The line above the name: "Shared by", "Neighborhood Spotlight by". */
  kicker: string;
  name: string;
  /** Brokerage · phone (their email when they gave no phone). */
  line: string | null;
  photoUrl: string | null;
  /** The picture is a company's logo: shown whole above the name, not cropped to a circle. */
  logo?: boolean;
  /** For the QR code's source; null counts the scan as `video`. */
  slug: string | null;
};

/** Everything a cut is drawn from besides the film; kept on its row. */
export type CutDetails = {
  place: string;
  /** Under the place: a community's "Suwanee, GA". */
  sub: string | null;
  /** Seconds taken off the film's end — its own closing card (`endCardTrim`). */
  trimS: number;
  sharer: CutSharer | null;
};

/** What a row is checked against: a new design, name, phone or photo asks for the cut again. */
export const cutKey = (d: CutDetails) => `${CUT_VERSION}:${JSON.stringify(d)}`;

/** How long the worker's card fades in over the film's last shot (`END_CARD_FADE`, worker.py). */
const FILM_CARD_FADE_S = 0.6;

/**
 * The seconds at a film's end that are its own closing card. The worker
 * writes the card's share of the runtime on the last played clip
 * (`end_card_s`, film_timeline.py); the card starts fading in that long plus
 * the fade before the end. Nothing recorded — an older cut, a film with no
 * card — takes nothing off.
 */
export function endCardTrim(orderedClips: unknown): number {
  if (!Array.isArray(orderedClips)) return 0;
  for (const clip of orderedClips as { end_card_s?: unknown }[]) {
    const s = Number(clip?.end_card_s);
    if (Number.isFinite(s) && s > 0) return Math.round((s + FILM_CARD_FADE_S) * 1000) / 1000;
  }
  return 0;
}

const AGENT_LINE = (brokerage: string | null, reach: string | null) =>
  [brokerage, reach].filter(Boolean).join(' · ') || null;

/** An agent as the card names them; `own` is their own Spotlight rather than Percho's film. */
export function agentSharer(
  agent: {
    name: string;
    brokerage: string | null;
    phone: string | null;
    email?: string | null;
    headshot_url: string | null;
    slug: string;
  },
  own: boolean,
): CutSharer {
  return {
    kicker: own ? 'Neighborhood Spotlight by' : 'Shared by',
    name: agent.name,
    line: AGENT_LINE(agent.brokerage, agent.phone || agent.email || null),
    photoUrl: agent.headshot_url,
    slug: agent.slug,
  };
}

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

/**
 * The mark over the film: the icon and the name at the top, centred, and the
 * name again, large and translucent, across the middle — a crop that takes
 * the top off still leaves it (owner 2026-12-03: 「现在的水印太小 很容易被截掉」,
 * 「上面的logo和字移到正中间上方」, and "B" of `/demos/share-watermark-v1`).
 * Transparent elsewhere.
 */
export function markHtml(frame: Frame): string {
  return page(
    frame,
    'transparent',
    `<div style="position:absolute;left:0;right:0;top:0;height:calc(var(--u)*26);background:linear-gradient(rgba(0,0,0,.38),rgba(0,0,0,0))"></div>
<div style="position:absolute;left:0;right:0;top:calc(var(--u)*5);display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*2.2)">
<div class="icon" style="width:calc(var(--u)*10);height:calc(var(--u)*10)">${ICON}</div>
<div style="color:#fff;font-size:calc(var(--u)*5.6);font-weight:700;letter-spacing:-.01em;text-shadow:0 1px 6px rgba(0,0,0,.45)">Percho</div>
</div>
<div style="position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;color:rgba(255,255,255,.36);font-size:calc(var(--u)*28);font-weight:800;letter-spacing:-.02em;text-shadow:0 2px 12px rgba(0,0,0,.22)">Percho</div>`,
  );
}

const esc = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The type size (in `u`) at which a line of this length fits `width` u on one
 * line — `max` when it fits already, never under `min` (then it wraps).
 * Half the size is a fair width for a character of this face.
 */
export const oneLine = (text: string, width: number, max: number, min: number) =>
  Math.max(min, Math.min(max, Math.floor((width / (text.length * 0.52)) * 10) / 10));

/** First and last name's letters: "Diane E. Kelly" is DK. */
const initials = (name: string) => {
  const words = name
    .replace(/[^\p{L}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean);
  const last = words.length > 1 ? words.at(-1) : undefined;
  return `${words[0]?.[0] ?? ''}${last?.[0] ?? ''}`.toUpperCase();
};

/**
 * The closing card, one page, in three levels (owner 2026-12-03: 「层次感不够
 * 文字有点多」): the place, large; whoever shared it, when the cut carries
 * their card; and one grey panel that is Percho's — the code beside the
 * vision line and where to get the app. Percho's icon and name stay where
 * the mark sits over the film, at the top, centred (「要么左上角 要么中间上方」).
 * The place has a picture beside its name — a frame of the film — and a
 * sharer's line is kept to one line where it can be (「community名字旁边加一个
 * 照片 地址尽量写在一行」).
 * `qrSvg` is the code as an `<svg>`; `photo` the sharer's picture and
 * `placePhoto` the place's, as data URIs (the job draws, fetches and grabs
 * them; this file stays free of all three).
 */
export function endCardHtml(
  frame: Frame,
  qrSvg: string,
  details: Pick<CutDetails, 'place' | 'sub' | 'sharer'>,
  photo: string | null = null,
  placePhoto: string | null = null,
): string {
  const who = details.sharer;
  const face = photo
    ? `<img src="${photo}" style="width:100%;height:100%;object-fit:cover;display:block">`
    : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:${GREEN};color:#fff;font-size:calc(var(--u)*7.5);font-weight:700">${esc(initials(who?.name ?? ''))}</div>`;
  const words = who
    ? `<div style="font-size:calc(var(--u)*3.1);font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:${GREEN}">${esc(who.kicker)}</div>
<div style="margin-top:calc(var(--u)*1.2);font-size:calc(var(--u)*6.8);line-height:1.12;font-weight:700;letter-spacing:-.01em;color:${INK}">${esc(who.name)}</div>
${who.line ? `<div style="margin-top:calc(var(--u)*1.4);font-size:calc(var(--u)*${oneLine(who.line, who.logo && photo ? 86 : 60, 4, 3.1)});line-height:1.3;color:${INK2}">${esc(who.line)}</div>` : ''}`
    : '';
  const sharer = !who
    ? ''
    : who.logo && photo
      ? `<div style="margin-top:calc(var(--u)*7)"><img src="${photo}" style="display:block;margin:0 auto calc(var(--u)*4);width:calc(var(--u)*40);max-height:calc(var(--u)*19);object-fit:contain">${words}</div>`
      : `<div style="margin-top:calc(var(--u)*8);display:flex;align-items:center;gap:calc(var(--u)*5);text-align:left">
<div style="flex:none;width:calc(var(--u)*21);height:calc(var(--u)*21);border-radius:50%;overflow:hidden">${face}</div>
<div style="min-width:0">${words}</div></div>`;
  const name = (size: number) =>
    `<div style="font-size:calc(var(--u)*${size});line-height:1.05;font-weight:800;letter-spacing:-.03em;color:${INK}">${esc(details.place)}</div>
${details.sub ? `<div style="margin-top:calc(var(--u)*2);font-size:calc(var(--u)*4.4);color:${INK2}">${esc(details.sub)}</div>` : ''}`;
  const long = details.place.length > 16;
  const place = placePhoto
    ? `<div style="display:flex;align-items:center;gap:calc(var(--u)*5);text-align:left;max-width:100%">
<div style="flex:none;width:calc(var(--u)*27);height:calc(var(--u)*27);border-radius:calc(var(--u)*4.5);overflow:hidden"><img src="${placePhoto}" style="width:100%;height:100%;object-fit:cover;display:block"></div>
<div style="min-width:0">${name(long ? 7 : details.place.length > 10 ? 8.6 : 10.5)}</div></div>`
    : `<div>${name(long ? 9.5 : 12)}</div>`;
  return page(
    frame,
    '#FFFFFF',
    `<div style="position:absolute;left:0;right:0;top:calc(var(--u)*5);display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*2.2)">
<div class="icon" style="width:calc(var(--u)*10);height:calc(var(--u)*10)">${ICON}</div>
<div style="color:${GREEN};font-size:calc(var(--u)*5.6);font-weight:700;letter-spacing:-.01em">Percho</div>
</div>
<div style="position:absolute;inset:calc(var(--u)*14) calc(var(--crop) + var(--u)*7) calc(var(--u)*10);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
${place}
${sharer}
<div style="margin-top:calc(var(--u)*${who ? 9 : 13});width:100%;box-sizing:border-box;padding:calc(var(--u)*4.5);border-radius:calc(var(--u)*5);background:#F1F4F0;display:flex;align-items:center;gap:calc(var(--u)*5);text-align:left">
<div class="qr" style="flex:none;box-sizing:border-box;width:calc(var(--u)*30);height:calc(var(--u)*30);padding:calc(var(--u)*2.4);border-radius:calc(var(--u)*3);background:#fff">${qrSvg}</div>
<div style="min-width:0">
<div style="font-size:calc(var(--u)*5.2);line-height:1.22;font-weight:700;letter-spacing:-.01em;color:${INK}">Feel the neighborhood first, then find your home.</div>
<div style="margin-top:calc(var(--u)*3);font-size:calc(var(--u)*3.9);font-weight:700;color:${GREEN}">Free on the App Store</div>
</div></div>
</div>`,
  );
}

/**
 * The encoder settings both parts are made with. They must be the same in
 * the body and the tail — profile, level, frame size, rate and timescale —
 * or the two cannot be joined without re-encoding. Bump BODY_VERSION when
 * they, the mark or the trim rule change: the kept bodies are then remade.
 */
export const BODY_VERSION = '4';

/** The end of both parts' filter chains: one colour description for the encoder to write. */
const SAME_COLOUR =
  'scale=out_range=tv,format=yuv420p,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709,setsar=1';

const x264 = (fps: number, kbps: number) => [
  ...['-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'high', '-level', '4.1'],
  ...['-pix_fmt', 'yuv420p', '-r', String(fps), '-g', String(fps * 2), '-crf', '21'],
  ...['-maxrate', `${kbps}k`, '-bufsize', `${kbps * 2}k`, '-video_track_timescale', '15360'],
  // A film arrives tagged (often full range) and a drawn page untagged; both leave
  // as BT.709 TV range, said the same way, or their headers differ (SAME_COLOUR).
  ...[
    '-color_range',
    'tv',
    '-colorspace',
    'bt709',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
  ],
  '-an',
];

/** What of the film is shown, and how long the page's own silence is, for a trim. */
export function cutSpans(durationS: number, trimS = 0) {
  // Never more than the card can cover, never most of a short film.
  const trim = Math.max(0, Math.min(trimS, END_CARD_S - 0.5, durationS / 2));
  return {
    shown: Math.round((durationS - trim) * 1000) / 1000,
    tail: Math.round((END_CARD_S - trim) * 1000) / 1000,
  };
}

/** ffmpeg: the film under the mark, less its own closing card — picture only. Inputs: the film, the mark. */
export function bodyArgs(o: {
  film: string;
  mark: string;
  out: string;
  fps: number;
  durationS: number;
  trimS?: number;
}): string[] {
  const { shown } = cutSpans(o.durationS, o.trimS);
  return [
    '-y',
    ...['-i', o.film, '-i', o.mark],
    '-filter_complex',
    `[0:v]trim=duration=${shown},setpts=PTS-STARTPTS[film];[film][1:v]overlay=0:0,fps=${o.fps},${SAME_COLOUR}[v]`,
    ...['-map', '[v]', ...x264(o.fps, cutVideoKbps(shown))],
    o.out,
  ];
}

/**
 * ffmpeg: the cut's whole sound. The film's plays to its end, so the music
 * closes under the page as it was mixed to, and silence fills the rest; a
 * film without sound is silence throughout.
 */
export function soundArgs(o: {
  film: string;
  out: string;
  hasAudio: boolean;
  durationS: number;
  trimS?: number;
}): string[] {
  const { tail } = cutSpans(o.durationS, o.trimS);
  const silence = (t: number) => [
    '-f',
    'lavfi',
    '-t',
    String(t),
    '-i',
    'anullsrc=r=48000:cl=stereo',
  ];
  const sound = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo';
  return [
    '-y',
    ...(o.hasAudio ? ['-i', o.film] : silence(o.durationS)),
    ...silence(tail),
    '-filter_complex',
    `[0:a]${sound}[a0];[1:a]${sound}[a1];[a0][a1]concat=n=2:v=0:a=1[a]`,
    ...['-map', '[a]', '-vn', '-c:a', 'aac', '-b:a', `${AUDIO_KBPS}k`],
    o.out,
  ];
}

/** ffmpeg: the closing page, faded in — picture only, made to join the body. Input: the card (PNG). */
export function tailArgs(o: {
  card: string;
  out: string;
  fps: number;
  durationS: number;
  trimS?: number;
}): string[] {
  const { shown } = cutSpans(o.durationS, o.trimS);
  return [
    '-y',
    ...['-loop', '1', '-framerate', String(o.fps), '-t', String(END_CARD_S), '-i', o.card],
    ...['-vf', `fps=${o.fps},fade=t=in:st=0:d=0.4:color=white,${SAME_COLOUR}`],
    ...x264(o.fps, cutVideoKbps(shown)),
    o.out,
  ];
}

/** ffmpeg: body + tail (named in the concat `list` file) with the sound, nothing re-encoded. */
export function joinArgs(o: { list: string; sound: string; out: string }): string[] {
  return [
    '-y',
    ...['-f', 'concat', '-safe', '0', '-i', o.list, '-i', o.sound],
    ...['-map', '0:v', '-map', '1:a', '-c', 'copy', '-movflags', '+faststart'],
    o.out,
  ];
}

/** Where a cut is kept (`ai-videos`, public): one per film, and one per film and agent whose card is on it. */
export const cutPath = (filmUid: string, agentId?: string | null) =>
  agentId ? `share-cuts/${filmUid}/${agentId}.mp4` : `share-cuts/${filmUid}.mp4`;

export type CutRow = {
  status: 'requested' | 'ready' | 'failed';
  url: string | null;
  requested_at: string;
};

/**
 * What the app is told about a cut it asked for. `later` — no file — is the
 * answer when the cut failed or the render Mac has not answered in
 * GIVE_UP_S. The film without its mark is never the answer (phase624: every
 * shared file carries Percho; phase604 was a bare film going out unnoticed).
 */
export function cutAnswer(
  row: CutRow,
  now: Date,
): { kind: 'ready'; url: string } | { kind: 'wait'; percent: number } | { kind: 'later' } {
  if (row.status === 'ready' && row.url) return { kind: 'ready', url: row.url };
  if (row.status === 'failed') return { kind: 'later' };
  const waited = (now.getTime() - new Date(row.requested_at).getTime()) / 1000;
  if (waited > GIVE_UP_S) return { kind: 'later' };
  // A cut takes about a minute; the figure is the wait, not a measurement.
  return { kind: 'wait', percent: Math.max(1, Math.min(95, Math.round((waited / 60) * 95))) };
}

/** A failed cut is asked for again once it is this old — the next tap, not the same one. */
export const RETRY_AFTER_S = 60;
