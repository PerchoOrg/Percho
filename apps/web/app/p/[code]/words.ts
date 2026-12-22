/**
 * The words of a buyer's own page (phase1063.13), in one place.
 *
 * The page was English and Chinese for a day; the owner, 2026-12-19, on the
 * drafts: 「不要中文 全英文就好」 — English only, as every other page of the
 * product (CLAUDE.md §1). The switch and the Chinese are gone; the words stay
 * gathered here so the page and its card foot say them alike. Pure.
 */
import type { PassReason } from '@percho/shared/picks';

export const WORDS = {
  text: 'Text',
  call: 'Call',
  email: 'Email',
  seeMap: (n: number) => `See all ${n} on a map`,
  exploreCommunity: 'Explore this neighborhood',
  exploreCity: 'Explore this city',
  /** A film's length as a player shows it: "1:02". */
  filmLength: (seconds: number) => {
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },
  medianPrice: 'median price',
  homesFit: (n: number, fresh: number) =>
    fresh > 0
      ? `${n} for sale that fit · ${fresh} new`
      : `${n} ${n === 1 ? 'home' : 'homes'} for sale that ${n === 1 ? 'fits' : 'fit'}`,
  noHomesFit: 'No homes for sale that fit right now',
  moreOutside: (n: number) => `${n} more for sale here outside your search`,
  priceOnRequest: 'Price on request',
  newBuild: 'New build',
  updated: 'Updated',
  like: 'Like',
  maybe: 'Maybe',
  pass: 'Not for us',
  note: 'Note',
  notePlaceholder: (place: string) => `A note for your agent about ${place}`,
  saveNote: 'Save note',
  passReason: {
    far: 'Too far',
    old: 'Homes too old',
    price: 'Over budget',
    style: 'Not our style',
    other: 'Something else',
  } as Record<PassReason, string>,
  nearby: 'Nearby',
  highlights: 'Highlights',
  more: 'More ›',
  less: 'Less',
  map: 'Map',
  tools: 'Tools',
  loadFailed: 'That didn’t load. Tap to try again.',
  noTools: 'No tools for this place.',
  mapFailed: 'The map could not load.',
  shortlist: 'Your shortlist',
  shortlistEmpty: (agent: string) =>
    `Tap Like, Maybe or Not for us on the communities above, then send them to ${agent}.`,
  shortlistCount: (liked: number, maybe: number, passed: number) =>
    `${liked} liked · ${maybe} maybe · ${passed} not for us`,
  sentTo: (agent: string) => `Sent to ${agent}`,
  send: (agent: string) => `Send my shortlist to ${agent}`,
  sendChanges: (agent: string) => `Send my changes to ${agent}`,
  sendFailed: 'That didn’t go through. Please try again.',
  follow: (n: number) => `Follow ${n === 1 ? 'this community' : `these ${n} communities`}`,
  followLine: (agent: string) =>
    `Get an email when a home that fits lists here. ${agent} still sends you picks too.`,
  followDone: 'Done. We’ll email you when a home that fits lists here.',
  yourEmail: 'Your email',
  followButton: 'Follow',
};

export type Words = typeof WORDS;
