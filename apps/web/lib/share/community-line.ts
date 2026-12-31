/**
 * The line under a shared community's title in a chat's link card (phase1615;
 * owner 2026-12-31, 「好啊，按照你说的这个版本做」): what this place has, by its own
 * first two Perks, in the order its page draws them. Of the 889 filmed that
 * day 34 had no Perk and keep the plain line.
 *
 * Never `communities.description`: Nextdoor's old text, never checked, which
 * says who lives there ("family-friendly", "young families") — what our own
 * Fair Housing page says we do not write (phase1614).
 */
import { type CommunityFacts, factTiers } from '@percho/shared/community-profile';

const PERKS = 2;

export function communityShareLine(place: {
  name: string;
  /** "Alpharetta, GA". */
  where: string;
  facts: CommunityFacts | null | undefined;
  hasFilm: boolean;
}): string {
  const perks = place.facts ? factTiers(place.facts).perk.slice(0, PERKS) : [];
  if (perks.length > 0) return perks.map((f) => `${f.line}.`).join(' ');
  return `${place.hasFilm ? 'Watch the tour of' : 'See'} ${place.name} in ${place.where}, with its schools, home prices and what is nearby.`;
}
