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
 * Put in order again 2026-12-27 (phase1356; owner: 「感觉里面有很多修修补补 尤其是
 * 规则这一块」), against the 1,751 answers on file. It had grown back by a rule a
 * case: questions that asked for what the rules then refused (the pharmacy,
 * the hardware store, the post office), a list of kinds that returned eight
 * lines of "nothing of this kind" an answer, a school's wording spelled out
 * that `schoolNote` holds where it is read. It is a step a list now, every
 * step numbered (owner, of a draft that numbered two: 「v8 里明明有很多步骤 为啥
 * 就两个写了steps?」) — the film's places, the page's, where it sits, a last
 * pass over the names — and each says what belongs in it and what does not. The two tiers of distance stayed word
 * for word: with "nearer is better" in their place the same eight communities
 * came back with a third of their places within a mile (6 of 92, from 18 of
 * 86) and twice as many past five. What looks like a patch is tried before it
 * is cut.
 *
 * FARTHER is new with it (owner: 「距离稍微远的现在完全不提 对于一个外州的人 是不是
 * 错过了一些重要的城市范围的介绍」). The film's places lie a mile and a half out at
 * the median and 98% within five, and a downtown past three miles was refused
 * outright — a rule made for one fountain in one film (2026-08-18: 「不应该有
 * 市中心的喷泉啥的 除非距离真的很近」) that also kept the town's name out of
 * everything. The pictures stay near; where the community sits is said:
 * `sits`, one sentence on what the city in the address hides (another review's
 * question that day: "what would a newcomer miss from the city name alone?" —
 * Fox Hills has a Marietta address and is nearer Sandy Springs' downtown,
 * across the river and the county line), and `farther`, three to five places.
 * Neither is filmed, and nothing prints them yet.
 *
 * The page's list (STEP 3) asks for local places first and, of chains, only
 * where the errands are done (owner: 「好」). Read over 30,432 names on file,
 * the local ones were the good part (63% at 4.5 stars or over) and 38% were
 * chains, the post office in 62% of answers. On the eight: 16.6 local places
 * an answer where there were 12.1, three chains where there were seven.
 *
 * The search budget is part of what is asked, so it is part of what is kept
 * and of the version: until phase1356 `research` added it after the run's
 * prompt was stored, and a change to it would have left no trace.
 *
 * Output contract is strict JSON. `source` is not proof-of-work — it is a page
 * the photo-ingest panel can later pull imagery from, so it should be the
 * place's own site wherever one exists.
 */

import type { FactTier } from '@percho/shared/community-profile';
import { withSearchBudget } from './search-budget';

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
  pois: TourPoiCandidate[];
  /** The page's places within five miles: looked up by name where the map search found them too. */
  around?: Array<{ name: string; highlight: string; approx_miles?: number }>;
  /** What the city in its address does not tell (phase1356): the county, the side of town, whose downtown is nearest. */
  sits?: string;
  /** Where the community sits (phase1356): the town's centre, what its side of the metro area is known for. Never filmed. */
  farther?: Array<{ name: string; what: string; approx_miles?: number }>;
  /** Why there are fewer than twelve `pois`, when there are. */
  short?: string;
  /** Asked until phase1356: eight lines an answer of kinds with nothing in them. Old runs hold it. */
  buckets_deliberately_skipped?: Array<{ bucket: string; why: string }>;
}

/** One line about the place itself, and the page that says it. */
export interface TourOwnLine {
  /** 34 characters at most: "Pool is a private club". */
  line: string;
  /** One sentence a buyer reads on tapping it. */
  why: string;
  source: string;
  /** The head a page draws it under and its place there, once it is sorted (`fact-tiers.ts`). */
  tier?: FactTier;
  rank?: number;
}

/**
 * The order a community's searches go in (phase1018): what every film and
 * Explore page needs first, the nice-to-haves last.
 */
const SEARCH_PLAN =
  "answer the must-haves first: (1) the community's own website, (2) its zoned elementary, middle and high schools, (3) the main grocery store, (4) the parks, trails and amenities nearest it; then dining and coffee; then everything else (errands, pets, fitness, civic). Do not let the budget run out before 1 to 4 are answered";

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

  return withSearchBudget(
    `Research ${ctx.name}, a residential community in ${place}${coord}, for a
short film and a page shown to someone deciding whether to live there. They may
be moving from another state and know nothing of the area.

STEP 1 — find the community's own website (HOA, subdivision, builder) and read
it, especially any "local info" or "area" page. Residents' own list of what is
nearby beats any search, and it is where the good photos live. Note the URL.

STEP 2 — THE FILM ("pois"): 12 to 15 places, each particular to this place and
with something to look at, in two tiers of distance from the community:
  Walkable (under ~0.5 mi) — the strongest material. List all of it.
  Within a 15-minute drive (~7 mi) — everything else. Nearer is always better.
Answer these, by name, for someone living at this address:
  Which ELEMENTARY, which MIDDLE, and which HIGH school do the children go to?
    Name all three, as the district names them today and however far they are
    — schools decide more purchases here than anything else on this list, and
    a missing tier is the gap a buyer notices first. Where the community is
    split between two zones, take the one its centre falls in.
  Where do they walk, run, or take a dog?
  Where do kids go on a Saturday? Where do adults work out?
  Where do they eat on a weeknight? Take coffee? Shop at a local market?
  What is the one local thing that is not in every suburb?
Leave out of the film:
- chains — Publix, Starbucks, Planet Fitness and their like. The film shows
  only what is particular to this place.
- the community's own gate, pool, clubhouse and courts — those come from its
  website through a separate path.
- a downtown, town square or stadium more than 3 miles away — it is the
  city's, not this community's, and goes under STEP 4.
At most 2 of a kind, schools apart, so 12 places are at least six kinds. The
kinds: schools, dining, nightlife, shopping, outdoor, waterfront, fitness,
kids, civic, pets, transit, other. Scan them at the end for anything real you
missed.

STEP 3 — THE PAGE ("around"): up to 25 MORE places within 5 miles that
residents use week to week, the local ones first: places to eat and drink,
shops, things to do, parks and trails. Of chains, only where the weekly
errands are really done: the grocery stores people here shop at (three at
most), one pharmacy, one hardware store, each by its branch's full name. No
post office, parcel shop, bank or gas station. Each place with one sentence a
resident would say about it, a fact, 18 words at most ("Paved greenway along
Big Creek, popular for cycling and long stroller walks"). No ratings.

STEP 4 — WHERE IT SITS ("sits", "farther"), for someone who has never been to
the area. First "sits", one sentence: what the city in its address does not
tell a newcomer — the county and the side of town it is on, whose downtown is
really its nearest, what lies across the city or county line. Only what would
not be as true at the other end of the same city. Then "farther": 3 to 5
places beyond the film's reach, up to about 40 minutes away, that anyone
living here would name: the downtown or square they call theirs, and what
this side of the metro area is known for — a lake, a mountain, a stadium, a
shopping or entertainment district, a university, the rail line into the
city. What the community's own site says it is near belongs here. Not a
hospital, and not the big city itself.

STEP 5 — go over the three lists once. Every name is looked up on Google Maps,
so spell it exactly as Google Maps does, branch included ("Publix Super Market
at Windward Commons", not "Publix"), and give no street address: it makes the
lookup worse. Take out of every list any place of worship, of any religion
(fair-housing rule, not taste), and whatever is identical in every suburb with
nothing to look at: urgent care, self-storage, a car wash.

OUTPUT — JSON only, no fences, no preamble
{
  "narrative_angle": "one honest, specific sentence on what defines this place",
  "community_site": "the community's own website from STEP 1 — omit if it has none",
  "pois": [{
    "name": "exact Google Maps name",
    "bucket": "one of the kinds above",
    "why": "why a buyer cares — 10 words maximum; of a school, what it is and how near, never whose it is",
    "approx_miles": 1.4,
    "source": "the place's own website, for photos — omit if it has none",
    "confidence": "high|medium"
  }],
  "around": [{"name": "exact Google Maps name", "highlight": "one sentence, 18 words at most", "approx_miles": 2.1}],
  "sits": "one sentence on where this is, beyond the city in its address",
  "farther": [{"name": "exact Google Maps name", "what": "what it is to people who live here — 14 words at most", "approx_miles": 12}],
  "short": "only if there are fewer than 12 pois: one line on why"
}`,
    SEARCH_PLAN,
  );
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
 * Asked with a search (`askWords`, phase1305): these are names, each looked up
 * on the map next.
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

/** A place to write its sentence for, with everything any run has said of it. */
export interface PlaceToSay {
  id: string;
  name: string;
  type: string | null;
  known: readonly string[];
}

const knownOf = (p: Pick<PlaceToSay, 'known'>) => p.known.join(' / ') || '(nothing)';

/**
 * One sentence for each place on the page after a film (phase698), written
 * again in phase1344: what a buyer could DO there. It was "what it is and what
 * you use it for"; owner 2026-12-27: 「这一句话应该告诉buyer 他们能做什么 而不是
 * 描述这个地点」, and of fifty drawn at random (`/demos/place-lines-50-v1`),
 * 「全部重写」. The place's name and kind stand over the sentence already.
 *
 * Written from what every community's run has said of the place, not from the
 * model's memory: with nothing to go on it is told to say nothing.
 */
export function buildPlaceNotesPrompt(places: readonly PlaceToSay[]): string {
  return `These places are near homes for sale. Somebody thinking of buying one of those
homes taps a place. For each, write ONE sentence that tells them what THEY could
do there if they lived nearby.

RULES
- Start with a verb: "Walk", "Pick up", "Let the dog". Speak to the buyer. Not what the place is:
  its name and kind are already printed over the sentence.
- Name the real thing to do: the trail, the dog run, the ice rink, the tacos. One or two things,
  not a list of four.
- 14 words at most. Plain words. No comma chains.
- Use only what WHAT WE KNOW says, or what anybody can do at a place of that type. Do not add a
  feature you are not told of.
- What we know was written for one neighborhood or another: use what is true of the place itself,
  never how near it is, or to what.
- If all you could say is what its kind already says ("Stop in for a meal", "Browse the shops"),
  answer with an empty string. No sentence is better than an empty one.
- No ratings, prices, opening hours or superlatives ("best", "top", "premier").
- Never who goes there or who lives nearby: no "kids", "family", "stroller", "seniors", "students".
- A private club: say it is for members.

PLACES (id | name | type | what we know)
${places.map((p) => `${p.id} | ${p.name} | ${p.type ?? 'place'} | ${knownOf(p)}`).join('\n')}

OUTPUT — JSON only, no fences, no preamble: an object from id to sentence
{"<id>": "sentence", "...": "..."}`;
}

/** Each sentence held against what is known of its place, by a second call that did not write it. */
export function buildPlaceNotesCheckPrompt(
  places: readonly (PlaceToSay & { line: string })[],
): string {
  return `Each line below is a place, what is known of it, and a sentence somebody wrote about what a
visitor can do there. Find the sentences that say something nobody told them.

A sentence is WRONG when it names a feature, a dish, an activity or an event that is neither in
what is known nor plainly true of every place of that type. A supermarket sells bread; a park has
somewhere to walk; not every park has a pond. Another wording of what is known is not wrong.

PLACES (id | name | type | what is known | the sentence)
${places.map((p) => `${p.id} | ${p.name} | ${p.type ?? 'place'} | ${knownOf(p)} | ${p.line}`).join('\n')}

OUTPUT — JSON only, no fences, no preamble: an object from the id of each WRONG sentence to what
it made up, in a few words. An empty object when none is.
{"<id>": "what was made up"}`;
}
