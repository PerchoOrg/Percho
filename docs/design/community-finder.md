# Community finder and preference cards — Design

> Status: **approved 2026-12-07 and built the same day** — the home facts
> (phase740), the feed's cards (phase741), the finder (phase742). The owner's
> answers: 「可以」 to Search opening on the grid (on the map since 2026-12-31,
> phase1604: 「买家点进 Search 时默认显示地图」); 「片子」 for what a tile opens;
> 「可以」 to the budget second and the side of town fourth; 「可以」 to the three
> new cards' copy; and on FMLS: 「不用考虑没有fmls的情况 我们已经有data access了
> 这只是正常用fmls的数据 全部方案和实现都根据fmls」. **So §5.3's gate and §6's
> three steps are history**: there is no stage without FMLS, the facts go
> straight into `profile.homeFacts`, and no admin tab was built to check them
> first. Also not built: §3.2 item 7 (the √n) — the clamp stays. Where this
> document and the code differ, the code and DEVLOG's phase740–742 entries are
> right. The owner-facing version, in Chinese with two working phones, is
> `/demos/community-filter-v3`
> (`apps/web/public/demos/community-filter-v3/index.html`). Rounds one and two
> are `/demos/community-filter-v1` (phase734) and `-v2` (phase736).
>
> Builds on `recommendation.md` (the score, the question cards) and replaces
> three rules in `apps/mobile/app/(tabs)/search.tsx`'s header (§2.6).

## 0. The problem and the two answers

Owner, 2026-12-06: 「主feed现在需要一个一个滑动看community 太多了用户滑几个不感兴趣就
走了 我们需要加一些filtering」, with the idea of rolling FMLS sold and active
homes up to the community. After two rounds he chose (2026-12-07): 「用版本四
并且在主feed里加问题以及tradeoff卡片引导取得用户preference 进行推荐」.

So there are two surfaces and one profile:

| | Search (find) | Feed (watch) |
|---|---|---|
| The buyer | has conditions in mind | is looking around |
| Percho | conditions, kinds, a grid of six to a screen | a question or a trade-off between films, one thing at a time |
| Effect | **removes** what does not match | **removes nothing**; orders what is next |

`recommendation.md` §1's "reorder, never remove" stands for the feed. Search is
where the buyer removes things, by their own hand.

A constraint that shaped the choice: the feed has no room for a row. The film
is 1080 × 1576 across the card (`theme/card-frame.ts`), and by
`theme/feed-page.ts` the page has 15 pt to spare at 393 × 852, 24 at 390 × 844,
37 at 440 × 956. A 40 pt row of filter chips drops the figures row or trims
the film on every iPhone.

## 1. What is real in the data

Measured 2026-12-07 on 141,525 closed Residential sales since 2024-12 (rows in
`~/Library/Caches/percho-fmls-attrs/`), for the 59 filmed communities:

- 55 have five or more sales (2,930 between them). `YearBuilt` and
  `PropertySubType` are filled on every sale, `BuildingAreaTotal` on 97%
  (finished basements included; `LivingArea` cannot be `$select`ed),
  `LotSizeAcres` on 94%; 99% of sales with an association carry a fee and its
  frequency.
- Bands that split the 55 evenly — built since 2020 / 2005–2019 / before
  (24 / 13 / 18); under 2,500 / to 3,500 / over, sq ft (20 / 16 / 19); dues
  under $100 / to $200 / over (15 / 20 / 20).
- **Price, size, lot, age and highway minutes are one axis here** (rank
  correlations: price–size 0.77, size–lot 0.77, size–minutes 0.67, lot–age
  −0.55): the dear places are the large, old, far ones. Dues and a gate are a
  second, independent axis (dues–price 0.06, gate–dues 0.53).
- A pool is not a choice (45 of 55 have one; dues $128 with, $113 without).
  52 of 53 have a home for sale, so "has homes for sale" filters nothing.
- By the highway on each card: GA-400 29, I-85 (with I-985 and GA-316) 22,
  I-575 4, others 4 — the most even cut of *place* the catalogue has.

## 2. Search becomes the finder

### 2.1 Screen

Top to bottom: the search field (typed search unchanged — `useSearch`, the
sheet, the request flow) with a `List | Map` switch at its right; one line of
slots — **Where · Budget · Home · More**; one line of kinds; a count; a
two-column grid.

- **List is the default.** Map is today's screen (`react-native-maps`, bands,
  marks, `MapRail`) drawn only for the communities that pass the conditions:
  `/api/mobile/map` rows filtered by the result's ids on the phone.
- **Slots** each open one sheet (`components/BottomSheet`, `medium`):
  - *Where* — the communities as dots (plain Views over a fixed frame, no map
    tiles) above the cities, each with its count.
  - *Budget* — a histogram of asking prices (`components/charts/Marks`) over a
    two-thumb slider; the buyer's own price centre, when known, is marked on it.
  - *Home* — houses / townhomes / condos (step three).
  - *More* — school grade, highway minutes; with step three, amenities, built,
    size, dues.
  Every option prints how many places are left if it is chosen, the other
  conditions as they stand; an option that leaves none is greyed.
- **Kinds** are words with an underline, one at a time, combined with the
  slots. Step one: Trails & water, Quiet streets, Golf club, Walkable (the
  tags `placeTags` already derives — 26 / 22 / 14 / 11 of 59). Step three adds
  New, Gated, On a lake, Townhomes, Big lots, Low dues.
- **Grid** — cover, name, `City · price · grade`. Order: the shared score
  (§4), "best match first"; with no evidence, the pool's own order.
- **Nothing matches** — the count says so and the grid lists up to six places
  that miss one condition, the asked-for city first.

### 2.2 A tile opens a deck of the results

The film, as a feed card, in a deck that pages through the result in grid
order; the header reads `‹ 16 places`. `/place` cannot do this today
(`lib/feed/place-deck.ts` knows `city` and `community`, and a community focus
never holds the community's own card). Needed: a `list` focus whose ids are
handed over in memory (as `primePlacePool` does), a `placeDeck` branch that
returns the pool's communities in that order, a `placeHeader` case, no
`city=` / `community=` on the request, and `TabBar activeKey="search"`.

### 2.3 Data

All of step one is on the phone already: Search loads the pool
(`useFeedPool`) and reads only its `geoUnits`. The finder filters
`pool.communities` — city, `glance.cells` (price, grade, minutes and the
highway's name), and `placeTags`. No new endpoint.

Known mismatch to settle while building: `/api/mobile/map` and search gate on
`fetchCommunityListCards()`, the pool on vertical-video ids with a playable
URL; the two sets were never compared.

Scaling: under `videosOnly` every pool page carries every filmed community
(~400 KB at 59). At a few hundred films the finder needs a lean list of its
own (id, name, city, cover, three figures, bands — about 300 bytes a row).
Not in these steps.

### 2.4 State and events

`state/finder.ts`, persisted the way `state/saved-view.ts` is: the conditions,
the kind, list or map. New `UsageEvent` types (`finder_filter`, `finder_open`)
— `/api/mobile/events` takes any type, so no server change.

### 2.5 Controls to write

No shared segmented control or slider exists. Both are written in JS over
`react-native-gesture-handler` and Reanimated, which the app has — no native
module, so the work can go out as an OTA.

### 2.6 Rules this replaces

`search.tsx`'s header records three owner rules: "No filter UI anywhere"
(§4.1, July), "No lens chips" (2026-11-27), and "the sheet is for typed
search, and nothing else … the map stays the subject" (2026-09). Version four
overturns all three; the header is rewritten with the new rule and the date,
the old ones kept as history. The rules about the map itself (no drill, no
boundaries, a tap never re-frames) are untouched.

## 3. Feed: question and trade-off cards

### 3.1 Today

Live since phase427 / 485: `isQuestionPosition` deals a card at deck positions
3, 7, 11… (`generate-feed.ts:680`); `pickPlaceQuestion` takes, of the seven
`places: true` questions, the one whose sides split the catalogue most evenly
(`:744`). The budget answer is two likes at its figure (`BUDGET_WEIGHT`,
`recommend.ts:422`); any other answer is +8 for the chosen side and −4 for the
other, of 100, and several answers saturate at ±8 (`answersPart`, `:779`).
"You said" on the You tab is read-only; only Reset removes an answer.

### 3.2 Changes

1. **The opening.** Budget at the second card, side of town at the fourth,
   then every fourth as now: `p === 1 || (p >= 3 && (p - 3) % 4 === 0)`. The
   first card stays a film.
2. **Order by what the score weighs**, not by evenness alone: budget
   (price, 27) → side of town (place, 26) → home kind (step three) → the
   trade-off with the most even split.
3. **Evenness is measured where the buyer could still land** — the places
   inside the budget and on the chosen side — not over the whole catalogue.
4. **One question per axis.** `to-trees-vs-new-streets`, `to-highway` and
   `to-closer-vs-more` ask the same thing in this catalogue (§1); they share
   an axis and one of them is asked. (The bank's axis rule exists but is not
   applied to place questions today.)
5. **Both sides must have places.** Today a side with curated `frames` lights
   with no place behind it (`to-club`, left). Require two places a side.
6. **Answers can be changed.** "You said" becomes rows; a row opens the
   question's two sides and Remove. (`revertSwipe` refuses trade-offs today.)
7. **Fix the saturation**: divide the sum by √n instead of clamping, so a
   third answer still counts.

### 3.3 The bank

| Card | Kind | Decided by | Split of 59 | Goes to | Step |
|---|---|---|---|---|---|
| `to-budget` Where does your budget sit? | question | the card's price | quartiles, $525K / $875K | price | live; moves to card 2 |
| `to-side` Which side of town? — Up GA-400 / Up I-85 | question | the highway on the card | 29 / 22 | place, half its weight | **new**, step one |
| `to-home-kind` A house, or a townhome? | question | kinds sold (FMLS) | 38 / 16 | answers | **new**, step three |
| `to-gate` Behind a gate, or lower dues? | trade-off | gated; dues under $100 (FMLS) | 16 / 15 | answers | **new**, step three |
| `to-trees-vs-new-streets` | trade-off | now the "new homes from" label (4 / 55); then year built (18 / 24) | | answers | live; data and door figures in step three |
| `to-highway` | trade-off | highway minutes ≤ 8 / ≥ 13 | 26 / 16 | answers | live; same axis as the one above |
| `to-quiet-vs-walkable` | trade-off | tags | 16 / 11 | answers | live |
| `to-club` | trade-off | golf club in the name or the film | 14 / 45 | answers | live |
| `to-outside-the-gate` | trade-off | tags | 24 / 4 | answers | live; rarely askable |

New matchers for `PlaceMatch`: `{ field: "highway", value }`,
`{ field: "homeKind", value }`, `{ field: "amenity", value }`,
`{ field: "dues", op, value }`, `{ field: "built", op, value }` — each read
from a figure `ItemFeatures` gains (§5.3).

`to-side` is a question about place, so like the budget it does not go
through `answersPart`: a community on the chosen highway gains half the place
part, one on the other loses a quarter. It is settled without asking once two
likes sit on one side and none on the other. The two doors are the two
largest groups among the places still plausible, named by their three
commonest cities, so the card follows the catalogue as it grows.

Not asked: schools (rule 6 of the bank); anything about who lives somewhere;
a pool.

New copy needs the owner's eye before it is committed (CLAUDE.md §6): the
three prompts and their door labels are on the demo page.

### 3.4 Unchanged

A door is tapped; a swipe past is not an answer and the question returns once;
one slot in twelve deals the side not chosen; both doors are pictured; no line
of text is added to a feed card.

## 4. One profile

The score is `@percho/shared/recommend`, as now. Two additions:

- The finder's grid is ordered by it (`scoreItem` over `pool.communities`).
- A Budget range or a Where set in the finder is a stated preference: it
  enters the profile as the budget answer and the liked-city tally do, at the
  same weights, replacing any earlier answer of that kind. It does not filter
  the feed.

## 5. Community home facts

### 5.1 Table

`community_home_facts`, one row per community — RLS on, no policies, like
`film_targets`: `community_id`, `fmls_names text[]`, `sales int`,
`kind_share jsonb`, `built jsonb` (p10 / median / p90), `sqft jsonb`,
`lot_acres jsonb`, `dues_monthly jsonb`, `amenity_share jsonb`, `window_from`,
`window_to`, `computed_at`. Adding a table only; nothing dropped.

### 5.2 Build

`scripts/admin/build-community-facts.ts` (`pnpm --filter @percho/web
community:facts [--apply]`), dry run by default, with `build-fmls-stats.ts`'s
guards (the live-dataset probe, a minimum row count) and its pacing; pure
logic in `apps/web/lib/fmls-stats/facts.ts`, tested. Two years of closed
sales, the fields of §1.

Matching is `normalizeSubdivision` + county, then the 2.5 km prefix rule
(`perchoMatcher`), then `scripts/admin/data/community-fmls-names.json` for the
hand cases (known: Del Webb at Chateau Elan, Sawnee Village, Palisades at
Sawnee Village). `match_community` on each sale's point is kept as a check,
not the join: polygons overlap and some places exist twice.

Rules: a kind counts at a fifth of the sales; an amenity at half the listings
(agents type these unevenly — 49 of 440 shares fall between 35% and 65%); a
range is the 10th to the 90th percentile; one sale is enough for a row (phase1574; five until then).

Run weekly from launchd, beside the listing refresh.

### 5.3 Serving, and the FMLS gate

`communities` is readable with the anon key and the pool reads `profile` that
way, so **anything written to `profile` is in the iOS app.** Hence two stages:

1. The facts table and a "Home facts" tab on `/admin/fmls` (service role,
   behind the admin login) — for the owner to check, community by community.
2. `community:profile` reads the table and writes a `homes` block (bands and
   display ranges, plus `basis`: "From 130 homes sold here since December
   2024") — only once FMLS has said in writing that community-level aggregates
   may be shown to buyers and the iOS app is a Vendor System (agreement §1.7,
   §3.1(iii), Appendix A). The pool then carries a lean `homes` object,
   `ItemFeatures` gains its fields, the finder's step-three conditions and
   kinds light up, and the Explore page gets a "Homes here" tile.

Withdrawal is one step each way: drop the table, rebuild the profiles
(agreement §13.4).

No model touches any of it — counts, medians and comparisons (§3.7).

## 6. Steps

| Step | Work | On the phone | Needs |
|---|---|---|---|
| 1 | The finder with Where, Budget, More (grade, highway) and four kinds; the result deck; budget at card 2; `to-side`; the axis rule; places on both sides; editable answers | Search opens on a grid; the feed asks the budget second | An OTA — JS only |
| 2 | The facts table, build, names file, admin tab | Nothing | One migration (adds a table) |
| 3 | `profile.homes`; Home and the rest of More; six kinds; `to-home-kind`, `to-gate`, figures on doors; "Homes here" | The finder and the cards as the demo's second setting shows | FMLS's written word and the app amendment |

Steps 1 and 2 are independent.

## 7. Tests that move

`place-score.test.ts` pins the seven place-question ids, `isQuestionPosition`'s
truth table and `cards[3]` being a question; `question-effect.test.ts` pins the
budget figures on the live-pool fixture; `place-deck.test.ts` pins that a
community focus holds no card of its own; `answered.test.ts` and
`recent.test.ts:98` pin the read-only "You said". Each changes on purpose.
`search.tsx` has no test; the finder's filtering, counts and near-matches go
into `packages/shared/src/finder.ts` (`apps/mobile/lib/search/finder.ts` until phase780) with tests.

## 8. Open with the owner

1. Search opens on the grid, the map behind the switch.
2. A tile opens the film (as drawn) or the Explore page.
3. Budget at the second card, side of town at the fourth.
4. The copy of the three new cards.
5. Whether to draft the letter to FMLS.
