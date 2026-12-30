/**
 * The lines a place's pages draw that the app was not built with (phase1123):
 * a city's history and plans, what a ranking is of, what a side of a metro
 * area is known for, the note under a place after a film. PURE.
 *
 * Only free text is listed. A label or a figure the app knows how to say
 * ("Relatively Low", "+15% from 2010 to 2020") is in the app's dictionary and
 * is left out by the caller (`appSays`); a name — a place, a school, a
 * photographer — is never translated and never listed.
 */
import type { AreaDetailDTO } from '@percho/shared/area';
import type { CityDetailDTO } from '@percho/shared/city';
import type { CommunityProfile } from '@percho/shared/community-profile';
import { tx, txKnown } from '@percho/shared/lang-tx';

const said = (lines: readonly (string | null | undefined)[]) =>
  lines.flatMap((l) => (l && /[A-Za-z]{2}/.test(l) ? [l.replace(/\s+/g, ' ').trim()] : []));

/** An English word that is not a name's: a name's own small words do not count. */
const ENGLISH = /(?<![A-Za-z'’-])(?!(?:and|for|the)\b)[a-z]{3,}(?![A-Za-z])/;

/**
 * Whether the app says the line itself, and all of it. A pattern with a hole
 * for a name also takes a sentence: by "Explore {x}", "Explore the wetland on
 * boardwalks" was drawn "探索 the wetland on boardwalks" (phase1520.1). Chinese
 * shows what is left over best, and the dictionary has a line in all four or
 * in none.
 */
export const appSays = (line: string): boolean =>
  txKnown(line, 'zh') && !ENGLISH.test(tx(line, 'zh'));

/** Two facts joined by " · " are looked up apart by the app, so they are listed apart. */
const parts = (line: string | null | undefined) => (line ?? '').split(/ [·—] /);

/** A place's facts, at any level: the line and the sentence under it. */
const factLines = (
  facts: Record<'good' | 'watch', readonly { line: string; why: string }[]> | null | undefined,
) => [...(facts?.good ?? []), ...(facts?.watch ?? [])].flatMap((f) => [f.line, f.why]);

export function cityLines(city: CityDetailDTO): string[] {
  return said([
    ...city.rankings.flatMap((r) => [r.title, r.scope]),
    ...city.history.flatMap((h) => [h.short, h.text]),
    ...city.planning.flatMap((p) => [p.title, p.text]),
    ...city.stats.flatMap((s) => [s.label, ...parts(s.note)]),
    ...city.compare.rows.flatMap((r) => [...parts(r.label), r.takeaway]),
    ...city.gettingAround.flatMap((r) => [...parts(r.label), ...parts(r.value)]),
    ...parts(city.education.measure),
    // A row of graduation rates is a place's name, or words with one ("Edmonds district").
    ...city.education.rows.flatMap((r) => parts(r.label)).filter((l) => ENGLISH.test(l)),
    city.education.note,
    ...parts(city.growth.takeaway),
    ...(city.forecast ? [city.forecast.takeaway] : []),
    // The city's facts (phase1386), as a community's.
    ...factLines(city.facts),
  ]);
}

/**
 * A metro area's page (phase1524). A part's name says where it is ("North,
 * along GA-400"), so it is listed, unlike a place's own name.
 */
export function areaLines(area: Pick<AreaDetailDTO, 'facts' | 'parts'>): string[] {
  return said([
    ...area.facts.flatMap(factLines),
    ...area.parts.flatMap((p) => [p.name, p.knownFor]),
  ]);
}

export function communityLines(profile: CommunityProfile): string[] {
  return said([
    ...(profile.events ?? []).flatMap((e) => [e.title, ...parts(e.where)]),
    ...(profile.dues
      ? [
          profile.dues.headline,
          ...profile.dues.included.flatMap((d) => [d.title, d.note]),
          ...profile.dues.separate.flatMap((d) => [d.title, d.note]),
        ]
      : []),
    profile.homeValue?.holding?.basis,
    ...(profile.homeValue?.holding?.rows ?? []).map((r) => r.label),
    profile.ranks?.note,
    profile.highway?.basis,
    profile.estimate?.basis,
    // The place's facts (phase1210).
    ...factLines(profile.facts),
  ]);
}

export function aroundLines(around: {
  kinds: readonly { places: readonly { type?: string; summary?: string }[] }[];
  filmPlaces?: readonly { type?: string; summary?: string }[];
}): string[] {
  return said(
    [...around.kinds.flatMap((k) => k.places), ...(around.filmPlaces ?? [])].flatMap((p) => [
      p.type,
      p.summary,
    ]),
  );
}
