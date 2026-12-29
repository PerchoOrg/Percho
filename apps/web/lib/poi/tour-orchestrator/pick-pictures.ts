/**
 * A new community film's photographs, settled before a word of it is written
 * (phase1419). PURE: `tour-steps/plan.ts` asks and keeps.
 *
 * Until now the writer of a new film named its pictures as it wrote, and the
 * films on show were told the other way: photographs a person had passed, put
 * together by kind, the lines laid over them (`retell.ts`). Owner 2026-12-28,
 * of new films beside those: 「全部和在线的统一」. So a new film's photographs
 * are chosen first, by this ask, and it is told as they are. What is looked up
 * is looked up for the places it shows and no others.
 *
 * The chooser cannot see a photograph, so what it is offered is thinned first
 * by the rules that told the owner's own picks from what he left (phase1372,
 * 89 photographs of twelve places): outside before a room, light before dark,
 * wide before upright, one copy of a view. With them a writer choosing by the
 * descriptions agreed with him in 86 of a hundred, without them in 81.
 */
import { z } from 'zod';
import { parseView } from '../photo-view';
import type { OwnFact } from './own-facts';
import type { TellingShot } from './telling';
import { PLACE_PICTURES, type ToldStop } from './told-script';

/** Photographs of one place the chooser is offered. */
export const OFFERED_PER_PLACE = 8;

const DARK = /\b(night|nighttime|night-time|dusk|twilight|sunset|after dark)\b/i;

/** What the rules go by. */
export interface Looks {
  width?: number | null;
  height?: number | null;
  tags: unknown;
}

/** By its view where one was read (`tag.view`), else by the tagger's category and words. PURE. */
function looksOf(p: Looks): { inside: boolean; dark: boolean; upright: boolean } {
  const tags = (p.tags ?? {}) as {
    view?: unknown;
    primary_category?: string;
    description?: string;
  };
  const view = parseView(tags.view);
  return {
    inside: view ? view.vantage === 'inside' : tags.primary_category === 'interior',
    dark: view
      ? view.light === 'dusk' || view.light === 'night'
      : DARK.test(tags.description ?? ''),
    upright: (p.height ?? 0) > (p.width ?? 0),
  };
}

/**
 * A place's photographs less the upright ones, the rooms and the dark ones,
 * each only while a film would still have its three of the place. A diner
 * known by its room keeps it. PURE.
 */
export function plainest<T>(photos: readonly T[], of: (photo: T) => Looks): T[] {
  let out = [...photos];
  for (const rule of ['upright', 'inside', 'dark'] as const) {
    const rest = out.filter((p) => !looksOf(of(p))[rule]);
    if (rest.length >= PLACE_PICTURES) out = rest;
  }
  return out;
}

export interface PickAsk<T extends TellingShot> {
  name: string;
  city: string | null;
  state: string | null;
  /** The community itself, each thing it has, then the places around it, the nearest first. */
  stops: readonly ToldStop<T>[];
  /** The community's Facts: what the voice will have to tell. */
  own: readonly OwnFact[];
  /** As many pictures as the film plays. */
  room: number;
}

/** Every picture once, by the id the ask gives it. */
function numbered<T extends TellingShot>(stops: readonly ToldStop<T>[]) {
  const out = new Map<string, { shot: T; stop: ToldStop<T> }>();
  const seen = new Set<string>();
  for (const stop of stops)
    for (const shot of stop.shots) {
      if (seen.has(shot.photo_id)) continue;
      seen.add(shot.photo_id);
      out.set(`p${seen.size}`, { shot, stop });
    }
  return out;
}

const isOwn = (stop: { home: boolean; own?: boolean }) => stop.home || Boolean(stop.own);
const isSchool = (shot: TellingShot) => shot.bucket === 'schools';

export function pickPrompt<T extends TellingShot>(
  ask: PickAsk<T>,
  last?: { text: string; problems: readonly string[] },
): string {
  const ids = new Map([...numbered(ask.stops)].map(([id, { shot }]) => [shot.photo_id, id]));
  const good = ask.own.filter((f) => f.side === 'good');
  const own = ask.stops.some(isOwn);
  return `A ninety-second film shows someone who may buy a home in ${ask.name}, a community in ${[ask.city, ask.state].filter(Boolean).join(', ')}, what it is like to live there: the community itself, then what is around it. Its photographs are chosen now; the voice-over is written over them afterwards. Choose them. You cannot see them: each is given by what it shows.
${
  good.length
    ? `
WHAT THE VOICE WILL HAVE TO TELL, so that there is a picture to tell it over:
${good.map((f) => `- ${f.line}`).join('\n')}
`
    : ''
}
THE PHOTOGRAPHS, the community's own first, then the places around it, the nearest first:
${ask.stops
  .map((stop) =>
    [
      `${stop.home ? `${ask.name} itself` : stop.own ? `${ask.name}: ${stop.name}` : `${stop.name}${stop.away ? ` [${stop.away}]` : ''}`}`,
      ...stop.shots.map((shot, k) => `  (${ids.get(shot.photo_id)}) ${stop.seen[k] ?? ''}`),
    ].join('\n'),
  )
  .join('\n')}

CHOOSE
- The ones that would best make someone want to come and see it. About ${ask.room} in all, which is what ninety seconds play; fewer where fewer are worth showing.
- ${own ? 'The community itself is the lead and gets the most room. ' : ''}Around it, a week of living there: its schools, somewhere green, somewhere to eat, something to do, wherever there is a good picture of one.
- At most ${PLACE_PICTURES} of any one place, never two of the same view. Of a place that is worth it, two or three rather than one.
- "open": the one the film opens on${own ? `, of ${ask.name} itself: the picture that says at a glance what this place is, from outside, by day` : ', from outside, by day'}.

OUTPUT — JSON only: {"open": "p2", "show": ["p2", "p5", "p9"]}${
    last
      ? `

YOUR LAST TRY, and what is wrong with it. Keep the rest:
${last.problems.map((p) => `- ${p}`).join('\n')}

${last.text}`
      : ''
  }`;
}

const answer = z.object({ open: z.string(), show: z.array(z.string()).min(1) });

export interface Picked<T> {
  /** The film's pictures: its gate first, else the opening named, then in the order of the stops. */
  shots: T[];
  problems: string[];
}

/** Less than this of the pictures there is room for is a thin film, when more are offered. */
const ROOM_LEAST = 0.75;

/** The photographs as chosen; null when it was no choice. PURE. */
export function readPicks<T extends TellingShot>(text: string, ask: PickAsk<T>): Picked<T> | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
  const parsed = answer.safeParse(raw);
  if (!parsed.success) return null;
  const all = numbered(ask.stops);
  const named = new Set([parsed.data.open, ...parsed.data.show]);
  const problems: string[] = [];
  const count = new Map<string, number>();
  // In the order of the stops, whatever order they were named in.
  let chosen = [...all].filter(([id, { stop }]) => {
    if (!named.has(id)) return false;
    if (stop.home) return true;
    const n = (count.get(stop.id) ?? 0) + 1;
    count.set(stop.id, n);
    return n <= PLACE_PICTURES;
  });
  if (chosen.length === 0) return null;

  const hasOwn = ask.stops.some(isOwn);
  let open = all.get(parsed.data.open);
  if (!open || (hasOwn && !isOwn(open.stop))) {
    problems.push(
      hasOwn
        ? `the film opens on a picture of ${ask.name} itself, not ${open ? open.stop.name : 'one that is not there'}`
        : 'the picture it opens on is not there',
    );
    open = (chosen.find(([, c]) => !hasOwn || isOwn(c.stop)) ?? chosen[0])?.[1];
  }
  // Its own gate opens the film where the gate is shown (owner 2026-12-16:
  // 「第二张是大门应该放到第一个」): the scheduler's order, which a film told over
  // chosen photographs did not go through. The air view named here played
  // before it, and the gate came second in twelve new films of twenty-one.
  const gate = (c: { shot: T; stop: ToldStop<T> } | undefined) =>
    c !== undefined && isOwn(c.stop) && / Entrance$/.test(c.shot.poi_name ?? '');
  const first = (gate(open) ? open : (chosen.find(([, c]) => gate(c))?.[1] ?? open))?.shot.photo_id;
  chosen = [
    ...chosen.filter(([, c]) => c.shot.photo_id === first),
    ...chosen.filter(([, c]) => c.shot.photo_id !== first),
  ];
  if ([...all.values()].some((c) => isSchool(c.shot)) && !chosen.some(([, c]) => isSchool(c.shot)))
    problems.push('no school is shown, and there are pictures of one');
  const offered = ask.stops.reduce(
    (n, stop) => n + (stop.home ? stop.shots.length : Math.min(PLACE_PICTURES, stop.shots.length)),
    0,
  );
  const least = Math.floor(Math.min(ask.room, offered) * ROOM_LEAST);
  if (chosen.length < least)
    problems.push(
      `${chosen.length} pictures are chosen and the film plays about ${Math.min(ask.room, offered)}: show more of what is good`,
    );
  return { shots: chosen.map(([, c]) => c.shot), problems };
}
