/**
 * Whether a photograph filed as a community's own shows another place
 * (phase1419): one question of each photograph a new film might show as the
 * community itself. Kept on the photograph (`ai_tags.elsewhere`), so it is
 * asked once.
 *
 * Listing agents label the town's square "Community" and a Topgolf "Aerial
 * View", and those galleries are most of what a community has of itself: six
 * films of the fifty made from nothing on 2026-12-27 showed another place as
 * their own, three of them opened on one. `namesOtherPlace` goes by the names
 * in a description, and "aerial view of a town center" has none.
 *
 * It asked of the town alone, and told the model that every lake, playground
 * and pool was the community's. Of the sixty communities made on 2026-12-30 a
 * reviewer sent 32 back at the first look, and 28 of the pictures marked were
 * another's: a marina as the community's lake, the city's park as its
 * playground, the patio behind one house as its amenities. Since version 2
 * (phase1508) it asks whose the place is, and is told what the community's own
 * listings name as shared. Tried on those 28 and on 395 the reviewers passed
 * as the community's own: 23 of the 28, and two of the 395, a mall and one
 * home's front walk. The tagger's model, asked the same, found 13 of the 28.
 *
 * Since version 3 (phase1519) a site's picture whose file is named in words is
 * asked with that name: a row of townhomes is any community's, and the file
 * said `park-place-smyrna`. Tried on 225 pictures of sites on the films on
 * show: of 91 known to be another's it finds 77 where version 2 found 66, and
 * seven of the other fourteen are no photographs at all (`isMadeUp`).
 *
 * What is not the community's is a closed list, and the picture has to show
 * it. Asked for "a different place", with a skyline among the examples, the
 * first wording sent away in-town neighborhoods' own aerials for the towers
 * behind them; asked for what no listing names, this one sent away a pond in
 * the woods and a basketball court.
 */
import { extractJsonObject } from '@/lib/utils/extract-json';

/** What the community's own homes sold with: how many, and the share of their listings that name each thing as shared. */
export interface SoldWith {
  sales: number;
  share: Readonly<Record<string, number>>;
}

/** The things a listing's community features name (`AMENITIES`, fmls-stats/facts.ts), in words. */
const THINGS: Readonly<Record<string, string>> = {
  pool: 'a pool',
  clubhouse: 'a clubhouse',
  tennis: 'tennis courts',
  playground: 'a playground',
  pickleball: 'pickleball courts',
  golf: 'a golf course',
  lake: 'a lake',
  fitness: 'a gym',
  trails: 'walking trails',
  dogpark: 'a dog park',
};
/** Fewer homes sold than this, and what no listing names says nothing. */
const MIN_SALES = 5;
/** Those whose absence says something; few communities have the rest. */
const COMMON = ['pool', 'clubhouse', 'tennis', 'playground', 'golf', 'lake', 'trails'];

/** What its listings name and what none does; nothing where too few homes sold to tell. */
function asListed(sold: SoldWith | null): string {
  if (!sold || sold.sales < MIN_SALES) return '';
  const { sales, share } = sold;
  const named = Object.keys(THINGS)
    .filter((k) => (share[k] ?? 0) > 0)
    .sort((a, b) => (share[b] ?? 0) - (share[a] ?? 0))
    .map((k) => `${THINGS[k]} (${Math.round((share[k] ?? 0) * sales)})`);
  const none = COMMON.filter((k) => !share[k]).map((k) => THINGS[k]);
  return `Of the last ${sales} homes sold there, this many listings name as shared: ${named.join(', ') || 'nothing'}.${none.length > 0 ? ` None names ${none.join(', ')}.` : ''}

`;
}

export function buildElsewherePrompt(of: {
  name: string;
  city: string | null;
  state: string | null;
  sold: SoldWith | null;
  /** The name of the file, on a picture of a web page whose file is named in words (`picture-file.ts`). */
  file?: string | null;
}): string {
  const { file } = of;
  const community = `${of.name}, a residential community in ${[of.city, of.state].filter(Boolean).join(', ')}`;
  const came = file
    ? `This photograph was on a web page about ${community}, as the file "${file}". A builder's or an agency's page also shows the town, the parks nearby, model homes and their other communities.`
    : `This photograph came with a home for sale in ${community}, as a picture of what the community shares. Listing agents also send pictures of the town, of a park or a lake nearby and of the home's own back yard that way.`;
  return `${came} Whose is its main subject?

${asListed(of.sold)}"town": a town square or downtown, a shopping street or centre, a shop, a restaurant or a bar, a school or a university, a stadium, a commercial entertainment venue, a civic building, the city's water tower, apartment blocks round a pond or a green.
"public": a park, playground, courts, pool, lake, marina, golf course, boardwalk or path of the public's, not this community's. The picture has to show it: a public park's pavilions and car park, a big indoor pool, a marina, a lake too large for one community, a boardwalk on a river, a path under a road bridge or marked for the public. That no listing names such a thing makes it likelier and is not enough alone: a pond, a trail or a basketball court of its own often goes unnamed.
"private": one home's own: its back yard, patio, deck, garden or hot tub, the pool behind it, a single house seen from the ground, a model home.
${file ? `"other": another community's or a rental complex's own: its sign, its homes, its pool or clubhouse.\n` : ''}"community": its entrance and signs, streets, homes, lawns, greens, woods and hills, and a pool, clubhouse, courts, playground, trails, pond, lake or golf course that is its own. So is a view from the air over its homes, streets or trees, with one house in the middle of it, or with the city's skyline or towers behind them.
${file ? `Where the file's name is that of another community, a park, a school or a place in town, or says a room or a model home, that is whose it is, whatever the picture looks like. A number, this community's own name or a word for a thing (a lake, a pool, an entrance) says nothing against it.\n` : ''}In any doubt it is the community's.

Answer with JSON only, in this order: {"subject": "what the picture is of, in five words or fewer", "listed": "do the listings name such a thing as shared: yes, no, or not asked", "signs": "what in the picture${file ? ' or the name of its file' : ''} says it is not the community's, else none", "whose": "community" or "town" or "public" or "private"${file ? ' or "other"' : ''}, "name": "only as lettering in the picture${file ? ' or the name of its file' : ''} says it, else null"}`;
}

/** Whose a place is that is not the community's; `other`, another community's, only of a named file. */
const OTHERS = ['town', 'public', 'private', 'other'] as const;

/** What a photograph of the community shows instead; `kind` null for the community itself. */
export interface Elsewhere {
  kind: string | null;
  name: string | null;
  /** Since version 2; an answer of version 1 was always of the town. */
  whose?: (typeof OTHERS)[number];
}

const text = (v: unknown, most: number): string | null =>
  typeof v === 'string' && v.trim() && v.trim().toLowerCase() !== 'null'
    ? v.trim().slice(0, most)
    : null;

/** As answered; null when it was no answer. PURE. */
export function readElsewhere(answer: string): Elsewhere | null {
  try {
    const a = JSON.parse(extractJsonObject(answer) ?? 'null') as Record<string, unknown> | null;
    if (a?.whose === 'community') return { kind: null, name: null };
    const whose = OTHERS.find((o) => o === a?.whose);
    if (!a || !whose) return null;
    return { kind: text(a.subject, 80) ?? whose, name: text(a.name, 120), whose };
  } catch {
    return null;
  }
}

/** The answer kept on a photograph, if it was asked. PURE. */
export const keptElsewhere = (tags: unknown) =>
  (tags as { elsewhere?: Elsewhere } | null)?.elsewhere;
/** Read, and another place's. PURE. */
export const showsElsewhere = (tags: unknown): boolean => Boolean(keptElsewhere(tags)?.kind);
