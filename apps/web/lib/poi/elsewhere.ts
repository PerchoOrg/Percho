/**
 * Whether a photograph filed as a community's own shows another place
 * (phase1419): one question, asked by the tagger's model of each photograph a
 * new film might show as the community itself. Kept on the photograph
 * (`ai_tags.elsewhere`), so it is asked once.
 *
 * Listing agents label the town's square "Community" and a Topgolf "Aerial
 * View", and those galleries are most of what a community has of itself: six
 * films of the fifty made from nothing on 2026-12-27 showed another place as
 * their own, three of them opened on one. `namesOtherPlace` goes by the names
 * in a description, and "aerial view of a town center" has none.
 *
 * What counts as the town's is a closed list, and the rest is the community's.
 * Asked for "a different place", with a skyline among the examples, it sent
 * away in-town neighborhoods' own aerials for the towers behind them (Pine
 * Hills, Grant Park: ten photographs of thirty-five). Tried as it stands on
 * the sixteen photographs known to show another place, forty-eight known to be
 * the community's own and those thirty-five: 16 of 16, none of the 48, and two
 * of the ten, both signs that name Zoo Atlanta.
 */
import { extractJsonObject } from '@/lib/utils/extract-json';

export function buildElsewherePrompt(of: {
  name: string;
  city: string | null;
  state: string | null;
}): string {
  return `This photograph came with a home for sale in ${of.name}, a residential community in ${[of.city, of.state].filter(Boolean).join(', ')}, labelled as a picture of the community. Listing agents also label the town that way. Is its main subject one of the town's places and not the community's?

Only these are the town's: a town square or downtown, a shopping street or centre, a shop, a restaurant or a bar, a university, a stadium, a commercial entertainment venue, a civic building, the city's water tower.
Everything else is the community's own: its entrance and signs, streets, homes, pool, clubhouse, courts, playground, lawns, greens, woods, hills, trails, lake or golf course. So is a view from the air over its homes, streets or trees, with the city's skyline or towers behind them or not. In any doubt it is the community's own.

Answer with JSON only: {"elsewhere": null} for the community itself or any doubt; else {"elsewhere": {"kind": "town square", "name": "only as lettering in the picture says it, else null"}}`;
}

/** What a photograph of the community shows instead; `kind` null for the community itself. */
export interface Elsewhere {
  kind: string | null;
  name: string | null;
}

/** As answered; null when it was no answer. PURE. */
export function readElsewhere(text: string): Elsewhere | null {
  try {
    const a = JSON.parse(extractJsonObject(text) ?? 'null') as { elsewhere?: unknown } | null;
    if (!a || !('elsewhere' in a)) return null;
    const e = a.elsewhere as { kind?: unknown; name?: unknown } | null;
    return {
      kind: typeof e?.kind === 'string' && e.kind.trim() ? e.kind.trim().slice(0, 80) : null,
      name: typeof e?.name === 'string' && e.name.trim() ? e.name.trim().slice(0, 120) : null,
    };
  } catch {
    return null;
  }
}

/** The answer kept on a photograph, if it was asked. PURE. */
export const keptElsewhere = (tags: unknown) =>
  (tags as { elsewhere?: Elsewhere } | null)?.elsewhere;
/** Read, and another place's. PURE. */
export const showsElsewhere = (tags: unknown): boolean => Boolean(keptElsewhere(tags)?.kind);
