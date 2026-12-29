/**
 * What an AREA's film does not show, whatever a city's or a community's does
 * (phase1441, phase1445, phase1449). One module, read where the area's photographs
 * are POOLED (`photo-pool.ts`) — so the writer is offered none of them, and no
 * step that puts another photograph in a refused one's place (`refilled`,
 * `swapMarked`, `swapRejectedPhotos`) can bring one in. Until phase1449 the
 * rule stood only where the writer was offered photographs, and a send-back
 * on Greater Atlanta's last picture was answered with a food hall's corridor
 * full of people. Owner 2026-12-29: 「最后一张照片还是有人」.
 */
import { CROWD_WORDS } from '@/lib/poi/tour-steps/shots';

/** The tagger's own words for people, as a city's pool reads them, and more: an area shows none. */
const PEOPLE =
  /\b(people|person|man|woman|men|women|visitors|vendors|guests|portraits?|cheerleaders?|athletes?|fans|crews?|marching band|players?|child(ren)?|kids?|crowds?|students?|spectators|pedestrians?|shoppers?|diners|audience|families|couple|cyclists?|runners?|golfers?|swimmers?|kayakers?|rowers?|rowing|crew team|rafters|performers?|patrons?|walkers?|riders?|commuters?|travell?ers?|passengers?|tourists?|hikers?|joggers?|residents|workers|staff|someone|bustling|busy|football game|ball ?game|class in session|band|team|car show|parade|ceremony|graduation|tournament)\b/i;

/**
 * A photograph with people in it: by what the tagger wrote of it, or by the
 * Curator's reading once it has one — people in front. People further off in a
 * wide view are not this (he passed a market's entrance at dusk the Curator
 * read as people in the middle distance). PURE.
 */
export function hasPeople(description: string, curator?: unknown): boolean {
  const c = (curator ?? {}) as { people_prominence?: unknown };
  return (
    c.people_prominence === 'foreground' ||
    PEOPLE.test(description) ||
    CROWD_WORDS.test(description)
  );
}

/**
 * A picture taken too near for an area's film: a room, or a stall, a counter,
 * a classroom's desks, a playground. Owner 2026-12-29: 「都会区和community不一样
 * 最好不要有那种市场里几个人那种过于生活化的照片」. PURE.
 */
export const tooNear = (description: string) =>
  /\b(interior|indoors?|inside|stalls?|counters?|deli|aisles?|corridor|classroom|class in session|playground|splash pad|food hall|dining room|tables?|display case|pastry|donuts?)\b/i.test(
    description,
  );

/** Why an area's film does not show a photograph, or undefined. PURE. */
export const notAnAreasPicture = (description: string, curator?: unknown): string | undefined =>
  hasPeople(description, curator)
    ? 'people in the picture — an area’s film shows none'
    : tooNear(description)
      ? 'taken too near for an area’s film'
      : undefined;
