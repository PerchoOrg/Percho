/**
 * Research prompt for the Community Tour pipeline.
 *
 * Rewritten 2026-08-19 with the owner, against measured evidence: POI output
 * fell as this prompt grew. ~800 input tokens returned 7-12 POIs; the 1221-token
 * version that followed returned 5. Every rule the pipeline already enforces in
 * code — the distance ceiling, the religious filter, Places resolution — was
 * spending model attention for nothing, because getting those wrong costs the
 * model nothing. They are one line each now, and the space went to recall.
 *
 * Two things drive recall: the buyer's own questions ("where do people buy
 * groceries") rather than a bucket enum, which produces classification instead
 * of memory; and reading the community's own site first, because Aberdeen's
 * HOA page listed four parks inside four miles that the agent never proposed.
 *
 * Output contract is strict JSON. `source` is not proof-of-work — it is a page
 * the photo-ingest panel can later pull imagery from, so it should be the
 * place's own site wherever one exists.
 */

import { OWN_LINES_MAX } from '@/lib/communities/own-lines';

export type TourBucket =
  | 'schools'
  | 'dining'
  | 'nightlife'
  | 'shopping'
  | 'outdoor'
  | 'fitness'
  | 'kids'
  | 'asian_community'
  | 'daily_errands'
  | 'faith'
  | 'work_hubs'
  | 'healthcare'
  | 'pets'
  | 'transit'
  | 'civic'
  | 'waterfront'
  | 'other';

export interface TourPoiCandidate {
  name: string;
  bucket: TourBucket;
  /** Why a buyer cares. Capped at 10 words — it was averaging 21. */
  why: string;
  /** Removed 2026-08-19: nothing read it. Optional so old runs still parse. */
  shot_note?: string;
  /** The agent's own distance estimate, in miles. Advisory: the real distance
   *  is measured from the resolved Places coordinate. Absent on runs that
   *  predate 2026-08-18. */
  approx_miles?: number;
  /** The place's own website — a photo-ingest candidate, not a citation. */
  source: string;
  confidence: 'high' | 'medium';
}

export interface TourResearchOutput {
  narrative_angle: string;
  /**
   * The community's own site, from STEP 1.
   *
   * STEP 1 has always said "Note the URL" — with nowhere in the output schema
   * to note it, so the model dutifully found the site, used it, and dropped the
   * address. Aberdeen's 31 hand-picked photos all came from
   * aberdeencommunity.org, pasted in by hand, while `communities.website` sat
   * null (owner 2026-08-20: "did we get main website url for the community?").
   * Optional so runs that predate the field still parse.
   */
  community_site?: string;
  /**
   * What the place has that its neighbours do not, and what an owner lives
   * with (phase1199) — for the side-by-side's "Trade-off" lines. Asked here
   * because STEP 1 already has the association's own pages open (owner,
   * 2026-12-23: 「这一次性的research 能和我们正在用的research合并吗？不用单独
   * 跑一次」). Optional: a run from before the ask has neither.
   */
  good?: TourOwnLine[];
  watch?: TourOwnLine[];
  /**
   * The community's age rule, when it has one (phase1245 — owner 2026-12-24:
   * 「要不要把55社区标记出来」, 「标」): asked in the same call, of the same
   * pages. Kept with the answer; `data/community-age.json` is what the
   * profile reads, and a person puts a checked answer there.
   */
  age?: { min: number; rule: string; source: string };
  pois: TourPoiCandidate[];
  buckets_deliberately_skipped: Array<{ bucket: string; why: string }>;
}

/** One line about the place itself, and the page that says it. */
export interface TourOwnLine {
  /** 34 characters at most: "Pool is a private club". */
  line: string;
  /** One sentence a buyer reads on tapping it. */
  why: string;
  source: string;
}

export function buildResearchPrompt(ctx: {
  name: string;
  city: string | null;
  state: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
}): string {
  const place = [ctx.city, ctx.state, ctx.zip].filter(Boolean).join(' ');
  const coord =
    ctx.lat != null && ctx.lng != null
      ? ` (centroid ${ctx.lat.toFixed(4)}, ${ctx.lng.toFixed(4)})`
      : '';

  return `Research ${ctx.name}, a residential community in ${place}${coord}, for a
short video tour aimed at someone deciding whether to live there.

STEP 1 — find the community's own website (HOA, subdivision, builder) and read
it, especially any "local info" or "area" page. Residents' own list of what is
nearby beats any search, and it is where the good photos live. Note the URL.

STEP 2 — answer these, by name, for someone living at this address:
  Where do they buy groceries? Eat on a weeknight? Take coffee?
  Which ELEMENTARY, which MIDDLE, and which HIGH school do the children go to?
    Name all three — schools decide more purchases here than anything else on
    this list, and a missing tier is the gap a buyer notices first.
  Where do they walk, run, or take a dog?
  Where do kids go on a Saturday? Where do adults work out?
  What errands — pharmacy, hardware, post — and where?
  What is the one local thing that is not in every suburb?
Each answer is a POI. Buckets exist to classify them afterwards, not to
prompt you: schools, dining, nightlife, shopping, outdoor, fitness, kids,
asian_community, daily_errands, work_hubs, healthcare, pets, transit, civic,
waterfront, other. Scan that list at the end and fill anything real you missed.

DISTANCE — two tiers, both measured from the community:
  Walkable (under ~0.5 mi) — the strongest material. List all of it.
  Within a 15-minute drive (~7 mi) — everything else. Nearer is always better.
Give approx_miles for every POI. Beyond 15 minutes is dropped, so do not list it
— except the schools: the zoned elementary, middle and high go in "pois" however
far they are, under the names the district uses today. Where the community is
split between two zones, take the one its centre falls in. That is for choosing
them: a school's "why" says what the school is and how near ("Middle school with
a STEM lab, half a mile up Majors Road"), never that it is zoned for, assigned
to or serves the community — which school a home gets is the district's to say.
A downtown, town square, stadium or festival street is the city's, not this
community's: include one only if it is under 3 miles and residents treat it as
their own.

RULES
- 12 to 15 POIs. Returning fewer is a failure — if you cannot reach 12, say why
  in buckets_deliberately_skipped rather than stopping quietly. Coverage of
  different kinds of place matters more than depth on any one.
- Max 2 per bucket, except schools, which may have 3 so every tier fits. With
  that cap, 12 POIs means at least six kinds of place.
- No places of worship, of any religion. (Fair-housing rule, not taste.)
- Skip what looks identical in every US suburb, or has nothing to look at:
  urgent care, dentists, chain pharmacies, self-storage, insurance offices,
  recycling and waste sites, car washes, bank branches.
- No chain in "pois" — Publix, Kroger, Target, Starbucks, Chick-fil-A, Planet
  Fitness and their like look the same in every suburb, and the film shows
  only what is particular to this place: the local market, the brewery, the
  square, the trail, the restaurant people drive in for. The chains residents
  use belong under AROUND below.
- Skip the community's own gate, pool, clubhouse and courts — those come from
  the community's website through a separate path.
- Names are resolved against Google Places, so spell each one exactly as Google
  Maps does, including the branch suffix ("Publix Super Market at Windward
  Commons", not "Publix"). Give no street address — it makes the lookup worse.

AROUND — then, separately, up to 25 MORE places within 5 miles that residents
use week to week and that are not in "pois": groceries and errands, shopping,
places to eat and drink, things to do, parks and trails. Each with one sentence
a resident would say about it: what it is, and what you use it for or why it
is good — a fact, 18 words at most ("Large Asian grocer with a hot-food
counter, where the weekly shop and lunch are one stop", "Paved greenway along
Big Creek, popular for cycling and long stroller walks"). No ratings, no
superlatives you cannot source, and do not repeat the place's name. These go
on a page of nearby places, not in the film. The same skips and spelling
rules apply.

OWN — last, from the pages STEP 1 opened (the association's or its management
company's site, its covenants, FAQ and fee pages) and the city's: up to ${OWN_LINES_MAX}
things the place itself has that its neighbours do not ("good"), and up to ${OWN_LINES_MAX}
an owner lives with ("watch"), the most telling first in each — limits on renting, fees or memberships that
cost extra, an amenity that is not included, a second association with dues of
its own, a road or a rail line at an edge, one way in and out. Each is a fact
about the PLACE in 34 characters or fewer, no full stop ("Private 200-acre
lake", "Pool is a private club"), with one plain sentence of why (120
characters at most) and the page that says it. Never who lives there, crime, how good the schools are, a
price, a home's size or age, a drive time, or the usual amenities (a pool, a
clubhouse, tennis courts). Never call a school "zoned" for or "assigned" to the
place: say how near it is. A listing portal's page (Zillow, Redfin,
Realtor.com, Homes.com, Compass) is not a source. Fewer is fine, none is
fine; never guess.
Look for each of these in turn, and write down what the pages say of it:
- whether the community itself limits renting a home out: a cap, a shortest
  lease, a wait before an owner may. Its own rule, not the city's law
- whether homes are still being built, by whom, and what is planned next to it
- what the HOA dues take care of (the lawn, outside walls, the roof, internet)
  and whether they differ by section or by type of home
- what costs extra: a club, golf, the pool, a boat slip, a fee at the sale
- what neighbours do together all year: a swim team, a tennis league, clubs,
  events
- what is allowed and what is not: pets, fences, parking, boats. That changes
  to a house need approval is so everywhere: leave it out
- what stands at its edges: a road, a rail line, a flight path, a park, water

AGE — only for an age-restricted community (55+, "active adult", housing for
older persons): the youngest a resident its rule asks for may be, the sentence
of the community's, its association's or its builder's own page that says so,
quoted exactly (160 characters at most), and that page. This is a rule of the
place, the one thing about who may live there that is said. Leave "age" out
for every other community, and when no such page says it: never from the
name, the builder's brand or a listing portal.

OUTPUT — JSON only, no fences, no preamble
{
  "narrative_angle": "one honest, specific sentence on what defines this place",
  "community_site": "the community's own website from STEP 1 — omit if it has none",
  "around": [{"name": "exact Google Maps name", "highlight": "one sentence, 18 words at most", "approx_miles": 2.1}],
  "good": [{"line": "34 characters at most", "why": "one sentence", "source": "the page that says it"}],
  "watch": [{"line": "34 characters at most", "why": "one sentence", "source": "the page that says it"}],
  "age": {"min": 55, "rule": "the page's own sentence — leave the whole \"age\" entry out unless the community is age-restricted", "source": "the page that says it"},
  "pois": [{
    "name": "exact Google Maps name",
    "bucket": "one of the buckets above",
    "why": "why a buyer cares — 10 words maximum",
    "approx_miles": 1.4,
    "source": "the place's own website, for photos — omit if it has none",
    "confidence": "high|medium"
  }],
  "buckets_deliberately_skipped": [{"bucket": "...", "why": "one line"}]
}`;
}

/**
 * The places a city is known for, by kind — for the page after its film
 * (phase726). Owner 2026-12-06, on Johns Creek's page listing a gym nobody had
 * heard of while Crunch, Catch Air and Life Time were missing: 「research的结果
 * 应该已经包含了热门景点 如果没有 改进prompt就好 不要单独搜索这一步」. So the
 * research call is asked for them, rather than a search ranked by review
 * count — which would never have found Medley, nineteen reviews old and the
 * place the city is talking about.
 */
export const KNOWN_PLACES_ASK = `KNOWN — a list of its own: the places INSIDE the city that someone who
lives there would name first, by kind. Four or five of each:
  outdoors — parks, trails, preserves, the river or lake
  do       — somewhere to go: gyms and clubs people actually belong to, cinemas,
             family entertainment, the library, golf
  eat      — restaurants, cafes and bakeries the city is known for
  shop     — its shopping districts and centres, and the stores people drive to
  errands  — where the weekly shop is done
Prefer the long-established and the well known, and include what has just
opened if the city is talking about it. A national chain only when it is
genuinely where people go (the one big gym, the one cinema). No places of
worship. Each with one sentence a resident would say: what it is, and what you
use it for or why it is good — a fact, 18 words at most, no ratings, and do
not repeat the place's name. Spell each name exactly as Google Maps does.`;

/**
 * The same ask on its own, for a city researched before the ask existed.
 * Answered from the model's memory (`askFromMemory`).
 */
export function buildCityKnownPrompt(ctx: {
  name: string;
  state: string | null;
  /**
   * A second pass for a page that came out thin (phase735): only these kinds,
   * eight of each, and none of the places already on the page.
   */
  fill?: { kinds: readonly string[]; have: readonly string[] };
}): string {
  const fill = ctx.fill
    ? `

THIS TIME — only these kinds: ${ctx.fill.kinds.join(', ')}. Eight of each, not
four or five. Every place must be INSIDE the city limits of ${ctx.name} itself,
not in a neighbouring city or the unincorporated county around it. Leave out
the ones already listed: ${ctx.fill.have.join('; ')}.`
    : '';
  return `You know ${ctx.name}, ${ctx.state ?? 'GA'} well.

${KNOWN_PLACES_ASK}${fill}

OUTPUT — JSON only, no fences, no preamble
{"known": [{"name": "exact Google Maps name", "kind": "outdoors|do|eat|shop|errands", "highlight": "one sentence, 18 words at most"}]}`;
}

/**
 * One sentence for each place on the page after a film that research did not
 * write one for (phase698). Research names its own places; the page's come
 * from the map, and only those research happened to name had a line — 13 of
 * Avensong's 29. Owner 2026-12-05: 「we need to add one highlight sentence for
 * this poi on what it is and what you use it for, or why it is good」.
 *
 * Answered from the model's memory, no search: the places are named, typed
 * and located for it, and the sentence says what such a place is for.
 */
export function buildPlaceNotesPrompt(ctx: {
  community: string;
  city: string | null;
  places: ReadonlyArray<{ id: string; name: string; type: string | null; miles: number }>;
  /** The places are a city's own (phase714): `community` is then the city's name. */
  scope?: 'city';
}): string {
  const where = ctx.city ? `${ctx.city}, Georgia` : 'Georgia';
  const about =
    ctx.scope === 'city'
      ? `These places are in and around ${ctx.community}, a city in Georgia.`
      : `These places are near ${ctx.community}, a residential community in ${where}.`;
  const lines = ctx.places
    .map((p) => `${p.id} | ${p.name} | ${p.type ?? 'place'} | ${p.miles.toFixed(1)} mi`)
    .join('\n');
  return `${about}
For each, write ONE sentence a resident would say to a newcomer: what it is,
and what you use it for or why it is good.

RULES
- 18 words at most. Plain words. A fact about this place or this kind of place.
- Do not repeat the place's name, and do not start with "A" followed by its type alone.
- No ratings, no prices, no opening hours, no superlatives ("best", "top").
- Nothing about who goes there or who lives nearby. Never that a school is
  zoned for, assigned to or serves a neighborhood.
- If you do not know the place, say what a place of its type is used for.

PLACES (id | name | type | distance from ${ctx.scope === 'city' ? 'its centre' : 'the community'})
${lines}

OUTPUT — JSON only, no fences, no preamble: an object from id to sentence
{"<id>": "sentence", "...": "..."}`;
}
