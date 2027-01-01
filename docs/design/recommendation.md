# Recommendation — Design

> Status: **Approved 2026-11-28; phase A built** — phase425, and its question
> cards in phase427 (designed in phase421; the owner's answers are in §11;
> what was and was not built is in §8). The owner-facing version, in
> Chinese with a playable simulator, is `/demos/recommendation-v1`
> (`apps/web/public/demos/recommendation-v1/index.html`) — the simulator's
> script is a working sketch of §4–§6 over the 28 live films.
>
> Implements `preference-learning.md` §1 (the loop) and §3.4 (trade-offs), and
> `discovery-feed.md` §1.3 (scope ranks, never filters) and §1.8 (asking is the
> cold-start half of the recommender). Where those describe a product that has
> since changed — a swipe is no longer a verdict (phase414), the build has no
> listings (phase308) — this doc follows the product.

## 0. The problem

Owner, 2026-11-28: 「如果有10000个视频 用户最感兴趣的是第10000个怎么办 永远刷不到」.

It is a real hole, and it has already bitten once. Today:

- `/api/mobile/feed` pages a fixed order (`offset`/`limit`, films first, then
  by name). The route's own comment records the August case: the one filmed
  community sat ~280th alphabetically and never reached the phone.
- Ranking happens on the phone (`generateFeed`, `rerankTail`), over the cards
  it has already downloaded. It cannot rank what it was never sent.
- A like moves its city's tally and nothing else, and dwell scales that
  (`swipeWeight`, 0.5–2×). A film watched through, the Explore page, a figure
  or the place's own deck opened each add half a like to the same tally
  (`applyInterest`, phase414) — phase421's first draft of this doc said they
  counted for nothing, which was wrong. What none of it reads is the place's
  price or character, and Map and Share say nothing.
- Trade-off cards are out of the communities-only mix (`COMMUNITY_ONLY_MIX`,
  `CITY_FILM_MIX`).

With 28 films none of this shows. With a listing feed it decides the product.

## 1. What it optimises

Not time in feed. A buyer is here to find where to live, so the measure is how
few cards it takes to reach three or four places that fit — likes, saves and
compares per card, not minutes.

Three rules carried over unchanged:

1. **Reorder, never remove.** An inferred preference moves a card up or down.
   Nothing removes one: the thumbs-down is gone (phase1586).
2. **No training chores.** No form, no progress meter, no unlocks.
3. **Every card can say why.** The score is a sum of named parts.

## 2. Items

Three levels — city, community, home — and a preference flows down them: a
liked city lifts its communities, a liked community lifts its homes. This is
what makes a large catalogue tractable: three likes score every home.

Each film has a feature row, all from stored facts — no model looks at the
film:

| Feature | Source | Today |
|---|---|---|
| city, county, lat/lng | `communities`, city geo units | yes |
| price | the card's own figure (`glance.cells`) | yes |
| school grade, highway minutes | the card's own figures | yes |
| safety / potential facts | `communities.profile` | yes |
| place tags: walkable, quiet, trails-and-water, dining, new-build, club | `dims`, `signals`, the price cell's label | 14 of 20 filmed communities; 6 have none |
| home: price, beds, sqft, year, lot | FMLS fields | with listings |
| film: completion rate, like rate | `mobile_events` | logged; too few users to use |

The `family` dim and every word about who lives somewhere stay out (§9).

## 3. Signals

A signal has a weight `w`. It updates the buyer's profile: a per-city tally, a
price centre (weighted mean of log price over positive signals), per-tag
tallies, and the level links (liked city → its communities, liked community →
its homes).

| Signal | `w` | Before phase425 |
|---|---|---|
| **Stated** — "What matters to you" (five, 0–3 each) | sets the weights inside the `stated` part of the score | orders Compare rows only |
| **Stated** — a question card answered | +2 chosen side, −1 the other | off in this build |
| Heart | +3 | city tally only |
| Share, add to Compare | +2 | nothing |
| Open Explore / `Communities ›` / Map / tap a figure | +1.5; a tapped figure also names its topic | +1.5 to the city tally (not Map) |
| Watched ≥ 75 % of the film, or replayed | +1 | +1.5 to the city tally |
| City film: jumped to a chapter | +0.5 to that topic | nothing |
| Left within 2 s | −0.5 | nothing |
| Ordinary swipe past | 0 — 「滑走不一定不喜欢」 | same |

In code a like is 1, so these are thirds: `INTEREST_WEIGHTS` and `SKIP_WEIGHT`
in `apps/mobile/lib/feed/signals.ts`.

Rules:

- **Negatives count half** on everything except the card itself. One card left
  at once must not sink a city.
- **Watch time is a fraction of the film's length**, never seconds — a city
  film runs two minutes, a community film forty seconds.
- **Signals fade.** Half-life 60 days; the current session counts double.
- **Every tally is capped** (±3, as `GEO_CAP` is today).

## 4. Score

Per buyer, per film. Starting weights, to be tuned from the log.

Price, place and schools lead. A place's tags are a tie-breaker; the answers
to the trade-offs add up since phase1635 (below), together under price and
under place (phase486; owner, 2026-11-30: 「最后用户决定去哪买租
价格影响很大 还有别的因素 剩余的包括community都是次要的」, 「价格 学区 位置等等都
是重要考虑因素」). Schools are read from the likes too — the owner chose this
("B") over Schools-raised-only, told of the fair-housing caution that had kept
it there: the grade follows the buyer's own likes, never who lives anywhere.

| Part | Max | Meaning |
|---|---|---|
| price | 27 | within 15 % of the price centre → full; falls off to negative past ~2× away; scaled by evidence; not applied to city films (a city's median is a different measure) |
| place | 26 | the city's tally; a city within 9 mi of a liked one gets 40 % of its lift |
| schools | 14 | the school grade against the liked places' (at or above → full, each letter below −0.4); plus, when Schools is raised, the grade on its own scale |
| stated | 8 | Cost and Convenience as raised, against the film's own figures |
| tags | 7 | shared place tags |
| answers | 24 | the trade-offs answered, 4 each up to six; a place on the other side loses as much, one on neither side gets nothing |
| level | 10 | a community of a liked city; a home of a liked community |
| film | 5 | new, or finished by most who start it |
| co-like (later) | up to 15 | "liked by people who liked yours" — §8 phase C |

Cities and communities bring two more (`standing` in `generate-feed.ts`; cities
since phase1637, communities since phase1641):
up to 10 for being near — to the places with a heart, or to the phone while
there are none — and up to 8 for the homes sold there in two years (`heat`; a
community's `homeFacts.sales`). They settle the order for a buyer who has shown
nothing, where it was the alphabet and the row ids (owner, 2026-12-31: 「你不能
完全就是 random 呀，你得根据销量或者是它的 popularity … 跟 city 一样」). A phone outside
Greater Atlanta, or nobody knows where, is taken to stand in Alpharetta.
The phone's pool itself is most sold first (`mostSold`), so a city's own deck,
Search before a word is said, and a metro area's cities are too. What buyers
watch and save is not counted yet: nine phones had saved anything in a month,
and the places they had been shown were the first few ids.

**Homes for sale come first** (phase1639; owner, 2026-12-31: 「先去把这些有
active listing 的小区和城市 … 最起码比其他没有的的这个优先级要高」). Above the score,
not a part of it. Communities and cities are dealt in this order
(`rankCommunities`, `rankGeoUnits`, `lib/feed/for-sale.ts`):

1. not yet seen, before seen;
2. what was asked for: the conditions of §5 and of Search;
3. a home for sale in it, before none — a place typed in Search stands with
   the first;
4. the score above, with its spread.

So nothing is hidden, and no taste lifts a community without a home for sale
over one that has one. On that day 773 of 889 filmed communities had one
(4,833 homes) and 61 of 89 filmed cities. The same order holds on a city's own
deck, in Search's finder, in "You may also like" (within its dozen) and in what
follows a place. No filter was built: it would take away 116 of 889.

**Answers add up** (phase1635; owner, 2026-12-31: 「答案可以累加，就是你喜欢的
东西越多，那当然这个可以累加了」). Until then the part was 8 wide and one answer
filled it: a place that met one of five answers stood level with one that met
all five. A buyer's kind of home is not in this sum: it is a condition, as the
budget is (`condition` in `content.ts`, `conditionsOf` in `opening.ts`), and is
asked first, then schools (`turn`); the rest by what each would change.

A hand-written additive table, not a trained model: there is no data to train
on, and the FMLS agreement (§3.7 in the signed text) forbids using Licensed
Data with any AI technology. A sum of stored fields is arithmetic. Replacing it
with a learned ranker over listing fields needs FMLS's written word first.
Behavioural data (`mobile_events`) is Percho's own.

## 5. Composing a batch

- **12 per request**, the next requested with 5 left (`FIRST_PAGE_SIZE`,
  `PREFETCH_DISTANCE` — unchanged).
- **The 3 cards after the one in front are fixed** (`RERANK_HOLD`): two are
  mounted with their films loading, the third is slack for a fast second
  swipe. The first draft said 2; the code's number is the right one.
- **From the 4th on, every signal re-deals** from the whole pool
  (`recomposeTail`). The effect of a like must be visible within a few cards,
  not at the next batch.
- **6 fit + 3 near + 2 explore + 1 other** (phase486; was 7 + 3 + 2). *Other*:
  the best place on the side of an answered question the buyer did not
  choose, in turn by question — 「我们的平台要open 要展示另一个维度 不要尝试去
  做决策 要给空间」. No such answer, or no such place: a fit. *Fit*: highest score. *Near*: good on price
  and tags, in a city with no evidence yet. *Explore*: the least-shown
  (city × price band) cells, in turn — this is the slot that reaches a film the
  buyer could not have asked for. **6 + 3 + 3** until the profile has about two
  likes' worth of evidence.
- **Diversity.** At most 2 in a row and 5 per batch from one city, and each
  further card from a city counts 15 % less, so two liked cities both show.
- **At most one question card per batch** (§6).
- **No repeats.** A card seen without a reaction may return once after 14
  days; a liked one lives in Saved; a hidden one never returns.
- **An end.** When nothing unseen is left, say so and point at Search, instead
  of looping.
- **The follow rule**, removed in phase404.7 until designed, is this: a like
  does not switch the feed to that place. Its next level gains `level` and
  `place`, so the next batch carries four or five of its communities instead
  of one or two — under the diversity rule above.

- **The first card is a community, and only Greater Atlanta comes unasked**
  (phase1639; owner, 2026-12-31: 「没必要第一个强默认就强制让他看到一个大区域」,
  「我们现在只 focus 在这个 Greater Atlanta」). `OPENING_SLOT` puts a community in
  front; the metro area takes the fifth place, before its first city. Another
  metro area and its cities are dealt only with a place chosen in Search
  (`ownGround`).
- **It starts in the north of Atlanta** (phase1642, `lib/feed/north.ts`; owner,
  2026-12-31: 「我们主要是在推亚特兰大北部 … 刚开始的时候，可以从这些北部的城市和
  community 开始，然后再混杂着这些销量比较高的」). Twelve communities and three
  cities of thirteen northern ones, then one from anywhere else and one
  northern in turn, each side near and most sold first. An answer (a budget)
  does not end it; a heart, or a search, does: from there it is the buyer's own
  taste. It never goes before what was asked for, nor puts a place without
  homes for sale before one with.
- **A deck's end leads on** (phase1639; `lib/place/whats-next.ts`): it says what
  was finished and its count, then three places to go, and the swipe goes into
  the first. A place outside Greater Atlanta opened by itself leads to Greater
  Atlanta at the first swipe (`lib/place/onward.ts`). Never a home.

**Cold start**: no onboarding form. The communities come three dozen at
a time (`HAND`), the nearest and most sold first; within a hand each is the
furthest from those before it on (place, price, kind), so each reaction rules
out the most. The 4th
card is the first question.

## 6. Question cards

The Two Doors card, its gesture, its six authoring rules (`content.ts`) and its
record of a choice as a fact (`TradeoffAnswer`) are reused as they are.

Its answer was the swipe, and since phase414 a swipe only turns the page — so
the card is answered by **tapping a door**: the door opens to 66 %, goes green,
takes its check, and the deck moves on by itself. A swipe past records
nothing; the question returns once, and a second swipe past retires it.
(`/demos/question-cards-v1`, phase424 — awaiting the owner.)

Of the bank's 32 questions, 7 are about a place. Fitting each to data and
photographs (phase424) left **seven to launch with — three old, four new**:

| | Question | Decided by |
|---|---|---|
| new | budget — two figures, the remaining pool split at its median, then again inside the chosen half | the card's price |
| new | highway minutes vs tucked away | the card's highway minutes |
| old | `to-quiet-vs-walkable` | `quiet` / `walkable` |
| old | `to-trees-vs-new-streets` | the new-build flag |
| new | a club vs none | the community has a golf club |
| new | trails-and-water vs restaurants | nearby counts |
| old | `to-closer-vs-more` | the city's drive downtown, against price |

Parked: `to-hoa` (no dues data; nearly every filmed community has a pool and
courts), `to-transit-vs-quiet` (no rail in these eight cities),
`to-culdesac-vs-sidewalks` (no street-shape data; it would repeat the quiet /
walkable question), `to-topofbudget-vs-room` (replaced by the budget question
until a buyer's ceiling is known). The other 25 are about the inside of a
house and wait for listings: asked now they would reorder nothing (rule 3).
Two questions first drafted in phase421 were dropped as duplicates of bank
questions on the same axis.

Needed:

- **The four new questions' copy reviewed by the owner** before it is
  committed (CLAUDE.md §6) — the drafts are on the demo page.
- **Door photos from Percho's own films** — they were listing photos. A side
  no frame depicts ("No club", a budget figure) stays unlit, as the bank's
  rule already has it.
- **A slot in the communities-only mix.**

No schools question, now or later: rule 6 of the bank stands. School grade
enters the score only through the buyer's own stated priority.

When to ask (phase485; owner, 2026-11-30: 「这个题是general的 帮助我们了解
preference就行 有图更好 不用实际的图也可以（但是要有图）」 and 「不用固定时间
或者卡片数量 如果我们觉得还不够了解用户想要的 我们就可以问」): a question is
open until we know its answer — answered, swiped past twice, or already
answered by the likes (the budget once three likes place the price, a
character question once its tag is settled). While one is open it is asked
at the next question slot — the 4th card, then every 4th, so three places
always sit between two questions; when none is open the slots are ordinary
cards. No clock and no daily cap. Of the open ones, the one whose two sides
split the catalogue most evenly goes first. Both doors must be pictured
(curated frames, else stills of places of that kind from the whole catalogue,
seen or not), or the question waits.

Before phase485 a question was weighed and pictured against the places not
yet seen, needed two of them on each side, and came at most once a day after
three answers or five likes. With 21 films a buyer who had seen them all
never saw a question again.

With 28 films a question reorders little. It is built now so the card, the
record and the ranking are joined before listings arrive.

## 7. Where it runs

Two layers.

- **Server picks the 12 from everything.** A ranking request carries a compact
  profile (tallies, price centre, stated weights, answers, seen and hidden
  ids) and returns cards. Stateless: no per-buyer table, and it works signed
  out. The response is per-buyer, so it leaves the CDN cache the pool response
  uses today; card bodies can stay cacheable by id if that cost shows.
- **Phone re-ranks the 12 at once**, as `rerankTail` already does, with the
  same scoring function — it lives in `packages/shared` so both sides agree.

Ranking on the server also means the table can be tuned without an App Store
release.

At listing scale the server scores a few hundred candidates per request, not
the catalogue: a coarse pass (place and price, indexed) takes the head, plus
the explore cells. The coarse pass is a ranking cut, not a filter — explore
slots draw from outside it.

## 8. Phases

| Phase | Work | Visible to the owner | When |
|---|---|---|---|
| A | The missing signals; the score table; 7 + 3 + 2; place questions back in the mix; in a dev bundle, the score sheet | A like shows a few cards on; an occasional question; small, because 28 films | **Built in phase425, on the phone** — see below |
| B | Server ranking over the whole catalogue; ~~an item-feature table~~; ~~the end-of-pool card~~ | Nothing — this is the road for 10,000 | **Built 2026-11-29, phases 459–461** (below) |
| C | Co-like across places (`/api/mobile/similar` does it for listings today); film completion in the score; tune the table from the log | Places liked by buyers with similar likes | ~1,000 buyers with ≥ 5 likes each. Earlier it is noise |

No new service and no new spend in any phase.

**Phase B, built on 2026-11-29 (phases 459–461)** — the owner: 「服务器端也要做 假设你有一些测试数据 不要被block 我们的目的是fmls接入后无缝衔接」. Phase427 had deferred it; he overruled that.

- **One score** (`@percho/shared/recommend`, phase459): neighbourhoods, city films AND homes, read from rows or cards by the same functions (`communityItem`, `cityItem`, `homeItem`). The buyer is a `Profile` the phone builds (`profileOf`) and sends; answers travel as matchers, so the server needs no question bank. The phone ranks homes by it too; phase303's separate home ledger and its photo-style term (vision tagger — out of bounds for FMLS photos) are gone.
- **The endpoint** (`POST /api/mobile/feed/ranked`, phase460): the next `limit` of each kind from the whole catalogue, in deal order; `pool` shaped as the pool endpoint's. The catalogue is read through the pool endpoint in process (same DTOs, same §0.2 gate), homes paged to the end, held 5 min. No feature table: at 10,000 homes the in-process read is enough — revisit `MAX_PAGES` and the hold when FMLS brings more.
- **Test data** (`synthetic-homes.ts`): `fixture: "synthetic"` ranks against up to 20,000 made-up homes on the real neighbourhoods, shaped as `PoolListingDTO`. Verified on production: a page in ~0.8 s; a cold buyer's 12 homes from 8 cities; after a liked neighbourhood 7 of 12 there and the rest near in price; after a budget answer the page moves to the figure.
- **The phone** (phase461): `RANKED_HOMES` = `LISTINGS_IN_APP` || a dev bundle with `EXPO_PUBLIC_RANKED_HOMES=synthetic`. On, the pool hook takes the pool endpoint's places with `listings=0` and its homes from the ranked endpoint, page after page; every signal asks for a fresh page 400 ms after the last one, and homes that arrive are dealt into the tail. Off — today's store build, and the owner's dev client — nothing changes. **Turning `LISTINGS_IN_APP` on for FMLS turns this on with it: no other change.**
- Not built: an end-of-pool card (the deck still loops; with 28 films a buyer would meet it daily) and the 14-day return (signals carry no dates).

**Question cards (phase427)**, as `/demos/question-cards-v1` showed them:
answered by a tap on a door (`DOOR_LEFT_TAP_TARGET` / `…RIGHT…`), the door
opening as the old drag opened it and the page turning 850 ms later; a drag
no longer moves the doors. Swiped past: counted (`questionSkips`), may return
in a later session, retired at two. Asked at the 4th card and every 9th
(`isQuestionPosition`) — the question whose two sides split what is left most
evenly, none when no side has two places, at most one a day after three
answers or five likes, never one the likes have settled. Scored by `place`
matchers (`placeMatches`), +1 / −0.5; the budget counts once, through the
price. A question is no longer kept in `seenIds`. You → "You said" lists the
doors chosen.


**What phase425 built** (`apps/mobile/lib/feed/place-score.ts`, and the edits
around it): the score's `place`, `price`, `stated`, `tags`, `answers` and
`level` parts for communities and city films; Map and Share as signals, and
each kind of interest at its own weight, remembered per card; the quick skip;
negatives at half; the neighbour-city lift; fit / near / explore in the order
the deck deals; the opening hand; the tail re-dealt from the whole pool after
every signal; the score sheet (hold the empty room above the card, dev bundle
only).

**What it left for later**, each for a reason:

- ~~Question cards~~ — built in phase427, as the demo showed them (below).
- The `film` part — no completion data worth reading yet.
- Fading (the 60-day half-life) and the 14-day return of an unreacted card —
  signals carry no dates today; adding them is a persisted-state change that
  is better made once, with phase B's request shape.
- A chapter jump and Compare as signals — the first has no topic weights to
  feed until question cards land, the second is not on the feed.
- The cap of five per city per batch — the 15 % step-down and the
  no-three-in-a-row rule did the job on the live pool.
- `stated` reads three of the five priorities (Schools, Cost, Convenience):
  a card carries no Safety or Potential figure to rank on.

**Is it working?** Too few users for an A/B test. Watch likes per 20 cards,
the share of cards left within 2 s, and cards until the first like. The score
is pure, so the event log can be replayed: were the liked cards ranked above
the skipped ones at the time they were shown? And the dev-bundle score sheet
lets the owner judge on his phone.

## 9. What it will not do

1. **Use or infer who lives somewhere, or who the buyer is.** The Fair Housing
   Act bars steering by protected class. No resident-describing feature; the
   `family` dim is excluded. **App language and device locale never enter
   ranking** — the audience is multilingual and this is where steering would
   creep in. School grade ranks only when the buyer states it. Co-like can
   carry a crowd's habits, so it is capped at 15 and the explore slots keep the
   whole range in front of everyone. This is an engineering reading of the
   repo's existing rules, not legal advice; a fair-housing lawyer should read
   this section before listings launch.
2. **Run FMLS data through AI** (§4).
3. ~~Let payment change a score.~~ **Overruled — paid content earns score**
   (owner, 2026-11-28: 「加分」, against the proposal here that agent films and
   Community Partner places score like any other). Nothing to build yet: the
   billing backend is dark and no paid content exists. When it does, two
   things are still to settle with him — how large the lift is (proposed: no
   more than one stated priority is worth, so it cannot outrank fit), and how
   the card says it is paid. The second is not optional: US advertising rules
   (the FTC's on native advertising and paid ranking) expect a paid placement
   to be disclosed, and his own study had 8 of 10 buyers
   naming commercial bias as what would stop them trusting such a tool.
4. Reward swiping; add a paid service; add a line of text to the card (the
   "why" lives on the You tab).

## 10. Relation to the code

| Today | Becomes |
|---|---|
| `apps/mobile/lib/feed/signals.ts` `applySwipe` | takes every signal in §3, not only a verdict — done for places (phase425) |
| `generate-feed.ts` `rankCommunities` / `rankGeoUnits` | `place-score.ts` (§4) — done; `rankListings` keeps its own ledger until homes return |
| `ratios.ts` mix tables | unchanged: fit / near / explore are the ORDER `rankCommunities` returns (`interleave`), so the slot machinery did not need to know (§5) |
| `content.ts` `TRADEOFFS` | + place questions with matchers on place features |
| `/api/mobile/feed` `offset`/`limit` | a ranked request (§7), phase B |
| `/api/mobile/similar` | extended to places, phase C |

## 11. The owner's answers (2026-11-28)

1. Question cards — 「给我看demo」: `/demos/question-cards-v1`. He replied
   「接着做」 without answering its three points, so phase427 built them as the
   demo drew them, for him to judge on the phone — the copy, the tap and the
   half-lit doors are each a small change if he wants another way.
2. After a liked city, four or five of its communities in the next batch, not
   a switch — 「行」.
3. School grade ranks only when the buyer states it — 「同意」.
4. Paid content — 「加分」: it earns score. See §9.3.
5. Start phase A — 「好」.
