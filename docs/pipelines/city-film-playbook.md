# City film & city card — playbook

**Status**: in use · **Last updated**: 2026-12-09 (§0: the pipeline makes a city film — phase843, phase849) · **Built on**: Suwanee, GA (phase318–333), Johns Creek, GA (phase344), Alpharetta, GA (phase346); all three recut as chapter films (phase354–355); Cumming, GA (phase356), Sugar Hill, GA (phase357), Buford, GA (phase358), Duluth, GA (phase364)
**Read this before making the next city** (Johns Creek → Alpharetta → Milton → Cumming → Sugar Hill/Buford).

Suwanee took fifteen phases, two rejected finished films and a dozen assemblies.
Everything below is what the owner's feedback settled, so the next city should
take one pass. The DEVLOG entries from 2026-11-14 to 2026-11-15 carry the full
history; this is the distilled version.

---

## 0. The pipeline — CURRENT (rebuilt 2026-12-10/11, phase875–918)

    pnpm city:add "<City>" <ST>                              # or "Add city" on /admin/pipeline/city-tours
    pnpm tour <slug> --city --steps film [--no-seedance]     # or "Run automated steps" on the city's page

`film` runs research → resolve → profile → photos(+commons) → ingest(+schools) → listings → tag(+fingerprint) → shots → tag(+fingerprint) → script → plan → generate → assemble → page on the Mac, and cuts OFF AIR. The admin strip shows 14 chips; click one to see what it read and made.

| Step | What it does now | Owner's words |
|---|---|---|
| research | gemini-4-carbon, the owner's V2.0 prompt: 15–18 places + neighbourhoods + everyday places, each fact with url/quote; comparison cities, differentiators, trade-offs, takeaways; and the TELLING (hook, spine, tone, opening — told other cities' openings). ~6 min, ~$0.64. Search links resolved to their pages. | 「这一步应该是全部管线的基础」 |
| profile | census figures and drives by code; searched rankings/history/plans/schools TAKEN AS RIGHT, dropped only when obviously wrong (no rank, an old list, no year); no page re-checks | 「profile做成一个增强功能 假设数据是对的 除非找到明显的错误」 |
| photos … tag | every place's photos fetched and tagged BEFORE anything is written | 「根据大方向取素材 … 选择好的素材」 |
| shots (Pictures) | searches the `visual_hook` of the places research marked hero/supporting | |
| script | ONE Carbon draft (`askLong`) from the telling and the photos there are — it sets sections, order, lines, photos. No check after the draft: rule findings are saved as `script.notes`. In code: only places with photos offered, photoless places listed "never name", schools rule from photos, wide-only city views, a reserved closing aerial, photos ordered as the line names places (`orderBySaying`), each figure card on the shot where its words are said (`timeCallouts`), 220 words; cards by section like the hand-made films (`CARD_KIT`, phase948 — 「字幕还是有点少 你参考下suwanee或者jc 给一个规则出来」): Overview a ranking (else population + growth), Schools each school's standing, Homes value / rent + owned-or-rented share / income against the state, Commute downtown off-peak + rush and the average trip, other lines a place's size — 12–16 a film, said aloud; in code `paceCards`: never a year, a figure once, never two shots in a row (the better kind stays), at most 16 (phase937's one-a-line cap left Roswell 6 and Lawrenceville 5; phase936's fifteen were years and repeats 「矫枉过正」). `--steps section --section <homes|schools|commute|life|about> [--notes "…"]` (phase955) rewrites ONE section, the other lines kept byte for byte and their voice reused (「城市的五个部分可以独立编辑 … 这样每次修改的成本就很小」); the worker cuts a city film's picture section by section and keeps each section in `clip-renders/sections/` (`scripts/render-worker/sections.py`), so a re-cut cuts only the sections whose clips or cards changed, then lays narration and music over the joined film. `--steps cards` adds the cards a film already written lacks, its lines and photos kept, then `plan,generate,assemble`. | 「一遍就够 只有报错才retry」「不要再做post check了」「旁白要非常贴合画面」「字幕显示的时候需要配合声音」 |

No `story` step any more (research sets the telling; the script is written from the material). A step that fails is stopped and shown to the owner — never re-run in a loop. Test on a live city only through an inactive copy (its around page lists every `city_pois` link; `script` writes `cities.profile`).

The rest of §0 is how the pipeline got here — kept for its reasons, superseded where it disagrees with the table above.

## 0.1 History: the pipeline (phase843, rebuilt on highlights in phase849)

**One command, start to finish (phase861)** — owner 2026-12-09: 「出片 把所有流程都自动化进管线」:

    pnpm city:add "<City>" <ST>                 # or "Add city" on /admin/pipeline/city-tours
    pnpm tour <slug> --city --steps film        # or "Run automated steps" on the city's page

`film` runs profile → story → research → resolve → photos → ingest → commons → listings → schools → shots → tag → fingerprint → script → plan → generate → assemble → page, on the Mac (about an hour), and cuts OFF AIR — a city's cut always is. The owner reviews it on the page (or `pnpm film:review page <name> <slug> --city`) and puts it on show; a change to the direction is `--steps story --from <run> --notes "…"` and then the rest of the chain with `--run`.

Going on show is `pnpm film:review live <slug> --city`, and the page after the film goes with it (phase964): a city whose Tools lack a site every city carries (Redfin, Trulia and Homes.com need its row in `REDFIN_CITIES`) or whose limits are not stored is NOT put on show; once on show, a highlight without a sentence gets one (`city:around <slug> --notes`, no lookups), and a page still not whole fails the command. Kinds with fewer than four places are told, not held — `city:around <slug> --fill` asks again for them (Google lookups, about four cents a place).

Since 2026-12-09 a city film is made by the pipeline, nobody writing it. §1–§3
are still the rules — they are what the steps check — and §4's hand steps are
how the first eight cities were made; a new city follows this section.

The first pipeline film (Roswell, phase843–845) was written from 18 places,
74 usable photos and census figures: ten shots of eleven seconds, the town
square under three lines. Owner: 「城市的内容不够丰富，编排也比较呆板 … 和
community 一样，我们也需要有 research 阶段、fetch 阶段、去重处理 … 在 research
阶段，需要去把一个城市的 highlights 找到」. The hand-made cities had 77–100 places
and 360–550 photos each. So the city pipeline is the community pipeline at city
scale, with its own arrangement:

| Step (`pnpm tour <slug> --city --steps …`) | Admin chip | What it does |
|---|---|---|
| `city:add "<City>" <ST>` | Add city | the row, centred on city hall, its limits from the Census Bureau, `inactive` |
| `profile` → `story` (phase850–854) | Profile · (story: command only for now) | FIRST, before anything is fetched: `profile` checks the city's figures, then one searching call on the strongest model (`gemini-3.1-pro-preview`) sets the film's DIRECTION — angle, hook, spine, opening, 9–12 beats (90–116 s, under two minutes), 7–10 highlights and the pictures each beat needs (`lib/cities/story.ts`). The callouts may print only checked figures, and each compared section must show its own (`requiredFigures`): Overview a ranking; Homes value, rent, income; Commute downtown minutes and the average trip; Schools a school's state standing (and graduation rate when known). Schools name an elementary, a middle and a high school, and a college only if it grants degrees inside the city. Shares: Overview 15–30%, Schools 18–30%, Homes 17–25%, Commute 15–22%, Life 15–22%. No praise words, every beat concrete, no people / one house / traffic in the pictures; openings may share words with another city's, not its point. `--from <run>` revises a direction the owner kept. Review page: `pnpm film:review story <name> <slug> --city`. Since phase856 the fetch and the script follow it: `research` takes the story's places instead of searching, and `script` writes one line per beat, keeping its callouts and choosing photos for its "pictures wanted". Between them: `pnpm film:review materials <name> <slug> --city` — each beat's wanted pictures beside the photos given to it |
| `shots` · `fingerprint` (phase859) | Pictures · Fingerprint (Mac) | `shots`: each picture the direction wants is searched on its own — a cheap call names the Google Maps place that would show it and a Commons query; what is found is fetched and filed to its beat (`beat_places`). `fingerprint`: a 64-bit dHash of every photo (Pillow, `scripts/admin/dhash.py`, `poi_photos.dhash`); copies within 8 bits are dropped, the best kept (measured: copies 0–7, different photos 12+). Then a cheap text call groups each beat's photos into SCENES, best first; nothing is dropped by words — the script and the materials page take at most 2 of a scene. Owner 2026-12-09: 「指纹是可以真正去掉相同的照片 文字是帮助决定同一个场景要不要取多个照片 去哪一个更好看 信息量更大」. A beat short of photos borrows by chapter: Homes neighbourhoods, Schools other schools, Commute roads, else the city's views. The pool also refuses traffic, gas stations, information boards, single shops and animals |
| `story --from <run> --notes "…"` (phase860) | — | revises a kept direction with the owner's changes in words; on a fresh run it carries the kept run's checked profile. Commute pictures are places inside the city people pass (main street, a named crossroads, a river bridge, City Hall) — a highway's photos are traffic, and the story step refuses one; a shopping street is shown by its historic buildings and district |
| script rules (phase862) | — | Every photo the script picks is shown to a vision model with its place, city and state (`lib/cities/place-identity.ts`): a clear "no" withdraws it for the city ("not this place — the identity check") and the writer chooses again — Google's "Roswell City Hall" held a photo of Roswell, New Mexico's courthouse. A callout that names a place sits on that place's own photo; a place with no photo is said, never put on screen; a Schools line plays schools' photos only (`placeProblems`). `shots` keeps what earlier runs found for the same wanted picture — a search answers differently each run |
| `page` + more script rules (phase863) | City Page (Mac) | `page` writes the rest of the city's page with no commit: its scored schools (`city:schools --city`), hazard ratings and everyday places (`community:safety --cities --city`) onto `cities.page_data` — read before the old `lib/cities/city-*.json`, which stand for the first eight — and the places after the film (`city:around`, on the limits `city:add`/`resolve` store). The identity check also names the photo's SUBJECT: a shopping centre, one business, an interior or a sign is withdrawn like a photo of somewhere else (Roswell's Town Center clock tower, City Hall's lobby directory). A Homes line plays neighbourhoods' photos only. A street in a story is found by a named building or square on it |
| `research` | Research (header) | the city's HIGHLIGHTS: two searching calls ask for places of ten kinds — signature, landmark, downtown, events, future, outdoors, schools, homes (neighbourhoods), daily, commute — each with ONE fact, the page that says it, and the place's own page (`lib/cities/highlights.ts`); plus the page-after-the-film places |
| `resolve` | Resolve (header) | each highlight on Google Maps, kept only inside the city's limits (a school and the way out of town excepted); no top-rated merchants |
| `photos` | Fetch POIs | eight Google photos per highlight |
| `ingest` | Fetch Sites | the city's government site and its visitors' site: each highlight's own page (found among the sites' links by the place's name) onto its place, the sites' pages about the city onto the city's general views. Only official pages and .gov (`city-sites.ts`) |
| `commons` | Commons | Wikimedia Commons by each highlight's name and the city's: PD / CC0 / CC BY only, title must name the place (`city-commons.ts`) |
| `listings` | Homes | FMLS listing galleries of the neighbourhoods research named, aerials first; the city's already-filmed communities' footage is linked, not fetched again (`city-homes.ts`) |
| `schools` | School Sites | a school holding fewer than three photos has its own site read |
| `tag` | Tag & Filter | describes and filters, the community rules |
| `profile` | Profile | census figures, drives, checked rankings/history/plans/schools — and every highlight's fact checked: on the page research cited, else restated from text the step fetched itself (the city's own page about the place, Wikipedia) and kept only when the quote and every figure are in that text (`city-facts.ts`) |
| `script` | Script | the film's lines from the highlights and the figures (below) |
| `plan` → `generate` → `assemble --off-air` | Plan · Render · Assemble | as before; a Seedance request the Curator refuses plays on the free engines |

A bare `pnpm tour <slug> --city` runs `research` through `tag`. The page's
**Highlights** panel lists every highlight by chapter with its fact, whether its
page says it, its photos by source and how many are usable, and what it still
lacks — look there before asking for a script.

**What a script may be written from** (`city-script.ts`):
- a highlight is offered once it has **three usable photos** (a school: one);
  usable = tagged, not rejected for the city, not food / an interior / people up
  close, one copy of a picture and one of each scene per place (`photo-pool.ts`);
- a highlight whose fact did not stand is offered to be SHOWN, and its line
  has to say something from the city's checked figures instead — a fact that
  tells nothing (opening hours, admission, who runs it) does not stand either
  (`tellsNothing`);
- places an earlier research linked (a restaurant, a brewery) are not offered.

**The arrangement** — every rule is checked, and a refused draft goes back to
the writer with the reasons (nine drafts):
- 10–12 lines; **every line over two or three photos of the place it is about**
  (two places of one kind may share a line), so the picture changes every 3–5 s;
- **a place is told under one line only**; a photo once; the city's general
  views may sit under any line;
- no photo is held past 5.5 s (`paceProblems`) and the plan ends by 1:56;
- the first line names the city and every line names the highlight it is over
  (`unnamedPlaces`); **a line never describes its picture** — it says what the
  viewer cannot see, and a place with nothing to say about it is not used (the
  reader call names such lines);
- chapters and sections as §2.2, opening on the Overview; **the order of the
  other four sections is chosen for the city and must be one no other city's
  film uses** (`sectionOrder`);
- figures are spoken ROUNDED in words and printed exactly on a callout; a figure
  in digits must be in the facts (`unknownFigures`); a reader call that cannot
  search names any claim the facts and the photos do not support;
- Seedance on at most three shots, the opening first, water and foliage only.

Still by hand after a film: `city:around` (the page-after-film places),
`city:schools`, `community:safety --cities`.

---

## 1. What a city card is

The card hierarchy is country → state → city → community → home. A city
answers **"what is this place as a whole"** — not "what is near this house".

- **The film** gives the feeling and three or four facts. ~1:30–1:50, never over 2:00.
- **The city page** carries the fundamentals, as charts a reader can stop on.
- **Never** a reel of places (v1, "看完我对这个城市没有基本的了解"), and never
  figures as slides (v2, "像ppt").

## 2. The film's shape — "one claim, then the proof"

Open on one sentence that says what the city IS ("Most suburbs just spread.
Suwanee built itself a downtown."). Every line after it is evidence. Suwanee's
chapters, in order. **This table is Suwanee's film, not a template** — owner
2026-11-16, on Johns Creek, which followed it line for line and spent 41 of
110 s on history: "刚开始一段历史讲了很多 … 不要千篇一律完全仿照suwanee 有没有什么
特色的 形式也不一定都一样". Start from what only this city has; history is one
line unless history IS the city; the next city takes a different spine and
opening from the one before it. What stays fixed is §3 and the city page.

| Chapter (`chapter`) | What the line does | Typical figure |
|---|---|---|
| overview | the claim; one ranking that makes it credible | #1 in Georgia for families |
| history | where it came from, in one or two lines | founding year over an old map |
| growth | how fast it grew | population counter, 1990 → 2020 |
| downtown | what it chose to build; where people gather; public art | the year it was built |
| schools | **every level**: elementary, middle, high, plus any college | each school's state rank |
| outdoor | trails, lakes, parks | — |
| commute | the drive to the big city | minutes, off-peak and rush |
| future | what is being built now | the year it opened |
| overview | one closing sentence | — |

14 lines, ~200 words, ~25 shots, cuts every 3–5 s.

### 2.1 The spine is chosen per city (owner 2026-11-16: "保证基准不乱 并且变化多一些")

**Fixed for every city** — the baseline: the rules in §3; the facts a film must
cover (one credible claim, schools at every level, the commute, what is new); the
city page's structure, which is where cities stay comparable.

**Chosen per city**: the spine, the opening, the hero subject, the form (length,
voice, pacing). Before writing, answer "what does only this city have?" — if the
answer fits the city next door, keep researching. Spines so far:

| Spine | How it runs | Suits |
|---|---|---|
| Claim → proof | one sentence of what the city IS, then evidence in chapter order | a city with one clear thesis (Suwanee) |
| Contradiction | now-first: the surprising gap, "it had X, it had Y…", the gap closed; history one line | a city with a tension (Johns Creek) |
| A route | follow a river, a road or a greenway; facts appear where the route passes them | a city with a strong line through it |
| A Saturday | one day, morning to night; figures only as callouts (direction D, phase324) | a city people use on foot |
| A hero subject | one signature thing takes a third of the film | horse country, a lake, a mill town |
| A calendar | the year's events as the spine; culture first | only with licence-clean event photos |
| One city, one county | open in the small city, say that its address reaches far past its limits, then widen to the county; county figures labelled as the county's, the city's own where they differ | a county seat whose mailing address is mostly unincorporated (Cumming) |
| A day | chapters in the order of a day — work, school, errands, parks, evening downtown, a night out — and the pictures follow the light | a city with a strong daytime AND night-time life (Alpharetta) |

No two consecutive cities share a spine or an opening. Record each film here:

| City | Spine | Opens on | History | Hero | Length |
|---|---|---|---|---|---|
| Suwanee | Claim → proof (recut as chapters, phase355) | aerial of Town Center + the claim + Fortune's #1 | one line: 1871 and the eightfold growth | the downtown it built — two lines, at the head of Life | ~1:55 |
| Johns Creek | Contradiction (recut as chapters, phase355) | a pond, a creek, then an office park: "#1 in Georgia, #5 in America. Until this year, it had no downtown." | none in the film — on the page | golf: Bobby Jones's club, four majors (`signature`); the film ends on the new town center | ~1:55 |
| Alpharetta | A day → sections in a buyer's order, ending at night (first city built as chapters, §2.2) | Lake Windward from the air (Seedance) + "a suburb people commute to" | none in the film since the 15% rule — on the page | Tech: 700 companies, 122,000 people by day | ~1:55 |
| Cumming | One city, one county (phase356) | City Hall with Sawnee Mountain behind it: "Forsyth County, Georgia, has one city" + fastest-growing city in the metro | none in the film — on the page | Lake Lanier (`signature`); the film is about the county that carries the city's address, and says so | ~1:59 |
| Sugar Hill | A hero subject: what the city runs (phase357); sections reordered — Overview → Life → Homes → Commute → Schools | City Hall across its plaza, then the rotunda with the city's name + the story of the spilled bag of sugar; no ranking (the mine shaft that first followed it was removed — owner: "太奇怪") | the name story is the opening; dates on the page | City-run (`signature`): theatre, amphitheater, gym, golf course, gas utility | ~1:58 |
| Buford | A hero subject that is a required chapter: Schools, a quarter of the film (phase358); Overview → Schools → Life → Homes → Commute | Phillip Beard Stadium from the air: "runs its own schools, and built its high school a sixty-two million dollar stadium" | one line IN the film — the Leather City, Bona Allen's saddles | the city school district: #18 high school, $85M campus, 15 football titles; no `signature` chapter | ~1:56 |
| Duluth | A route, north to south (phase364); Overview → Life → Commute → Schools → Homes | Rogers Bridge and the Chattahoochee (Seedance ×2): "runs south from the river to Interstate 85, and its story runs the same way" | in the film along the route: 1871, the name from Duluth, Minnesota | the route itself; no `signature` chapter | ~1:54 |
| Peachtree Corners | A plan (phase407): drawn up as an office park with neighborhoods, a city since 2012; Overview → Commute → Homes → Schools → Life | a Technology Park office across its pond (Seedance), the bridge with the city's name, City Hall at night with "2012" | one clause in the opening; dates on the page | Tech Park (`signature`): 1967, 2,300 businesses, Curiosity Lab's test track; Homes leads with no city property tax | ~1:45 |

### 2.2 The chapters (owner 2026-11-16/17: "模块化内容 可以让人自主选择 … 每一个章节可以做得独立一些可以单独拉出来看 … 每个city尽量覆盖")

A city film is told in chapters a viewer can jump to — the card's bar is cut by
them, the city page (app and web) has a chip for each — because nobody wants all
of it: one buyer only compares schools across cities. Every line's `chapter` is
one of these; the list is the same for every city.

| `chapter` | Chip | The question it answers | What it always contains | |
|---|---|---|---|---|
| `overview` | Overview | What kind of place is this? | one sentence of identity + one sourced ranking | **required** |
| `schools` | Schools | How are the schools? | the best-ranked elementary, middle and high school, graduation rate against the district; a college if there is one | **required** |
| `homes` | Homes | What does living here cost? | median home value, against the state, the recent trend, share owner-occupied — over streetscapes, never one house | **required** |
| `commute` | Commute | How long to get anywhere? | line 1, the same in every city: downtown Atlanta off-peak and at rush. Line 2, the city's OWN (phase361–362): average trip to work against Georgia (ACS), the road it is on, and a nearby job centre if it has one — never the share working from home (owner: "没有任何价值") — over that city's own road, not a skyline. Buckhead, airport, MARTA go on the page | **required** |
| `daily` | Daily life | Is everyday life easy? | hospital, library, where people shop | when it has the material |
| `outdoor` | Parks | Where do weekends go? | parks, trails, rivers and lakes | when it has the material |
| `downtown` | Downtown | Is there a centre? | what the centre is and when it was built | when it has the material |
| `events` | Events | What happens in a year? | festivals, concerts, public art | when it has the material |
| `signature` | named per city (`film.signature`: "Golf") | What does only this city have? | the one thing | when it has the material |
| `growth` | Growth | Is it growing; where is the work? | population trend, the main job districts | when it has the material |
| `history` | History | Where did it come from? | two or three dates | when it has the material |
| `future` | What's next | What is being built? | projects under way or approved | when it has the material |

Never a chapter: safety ("安全数据先不放"), who lives there, places of worship.

**What the viewer sees is five sections, not twelve chapters** (owner 2026-11-17:
"不要太多太密 大致的划分几个就好"). The card's bar, its row of names and the page
chips group the chapters (`CITY_FILM_SECTIONS` in `lib/cities/chapters.ts`):

| Section | Its chapters |
|---|---|
| Overview | `overview`, `signature`, `history`, `growth`, `future` |
| Schools | `schools` |
| Homes | `homes` |
| Commute | `commute` |
| Life | `daily`, `outdoor`, `downtown`, `events` |

A section is one stretch of the bar, so its chapters sit together in the film —
the profile check refuses a split section. The sections may come in any order.

**Every section takes at least 15% of the film** (`MIN_SECTION_SHARE`; the plan
step refuses a film with a shorter one). The card's bar is a timeline — a dot
where one section hands over to the next, each name under its own stretch — and
a name needs room: owner 2026-11-18, "确定一个区间最少时长 不完全均匀可以接受 但是
某个太短不好看". 15% of the narrowest card (343 pt) is 51 pt, which "Commute" fits
at 85% of full size; Alpharetta's first cut had Homes at 9% and Commute at 8% and
the names collided. In a 1:55 film that is about 17 s a section, so Homes and
Commute are two lines each, not one: value and trend, then rent and income;
downtown, then the airport, the nearest job centre and rail. With five sections
at 15% the remaining 25% is what the Overview and Life have to share beyond
their own floor — history, growth and what's next compete for it, and not all
of them make the film (they are all on the page).

**What makes a chapter watchable alone** (`lib/cities/chapters.ts` refuses a
profile that breaks the first four; `pnpm city:profile <slug> --check`):
- every line belongs to a chapter, and a chapter is ONE unbroken block;
- the four required chapters are there, and the film opens on the overview;
- a `signature` chapter has its name in `film.signature`;
- a chapter's first sentence stands on its own — no "it also had…", no pronoun
  reaching back into the chapter before; the card prints "CITY · <chapter>";
- at least two shots, and its own callouts;
- on the card every SECTION's name is visible without a touch (owner 2026-11-17:
  "如果不点击下面的进度条章节名不自己显示 我怎么知道有哪些章节呢？") — a band across
  the card's foot, edge to edge, that is a timeline: one line along its top edge
  is the film's progress, a dot marks where each section hands over to the next,
  and each name sits under its own stretch, the playing one lit; a tap starts a
  section, a drag scrubs; nothing moves inside a word (his picks of the demos at
  `/demos/city-card-bottom-v3/` and `/demos/city-card-band-dots-v1/`, 2026-11-18);
  — **since phase360 the timeline runs down the card's RIGHT edge** (his pick of
  `/demos/city-card-right-rail-v1/`, 2026-11-20: the band across the foot had
  gone stale): the line fills top to bottom, a dot at each handover, each name
  level beside its own stretch; tap to start a part, slide along it to scrub.
  Keep a callout's label inside the left 75% of the frame — the rail's words
  begin at about 78%;
- the four required chapters say the same KIND of thing in every city, so one
  city's Schools can be watched against another's.

The spine (§2.1) still varies: it is how the overview is put, the ORDER of the
chapters, and which one is the hero and runs longer. Length stays under 2:00 —
8–12 s a chapter, schools up to 20 — so a city carries nine or ten of the twelve.
There is no closing line that returns to the overview: the end card closes.

Suwanee and Johns Creek predated the list (no `homes`, a chapter told twice) and
were redone in phase355. What a recut costs an older film: the 15% floor takes the
time history had — Suwanee's two history lines became one, Johns Creek's left the
film — and Homes and Commute each need two lines' worth of pictures, which the first
photo pass never looked for (streets of houses, an apartment building, the airport,
a MARTA station). Find those before writing.

### 2.3 Motion: the script picks the photo, the orchestrator directs it

Owner 2026-11-17, on a cut that was 27 pans in 29 shots: "所有照片的效果都只是左右
滑动？？我们一整套的用在home 和community的编排去哪了 有针对性的对合适的照片要用
seedance 比如第一个 总体不要超过三个就好".

- The script decides photo, order and timing. Engine and move come from the tour
  orchestrator — the Curator's reading of each photo, the Scheduler's DepthFlow
  share, people ban, subject preferences and no-repeat rule, the Guard's Seedance
  prompt (`lib/cities/motion.ts`). A script may still name a Ken Burns `move`.
- **Seedance: at most three shots a film**, named in the script (`"seedance":
  true`), the opening first. A photo that already has a Seedance clip plays as it
  and counts. The plan refuses a photo Seedance cannot do — readable signage,
  people in the foreground, a facade or street perspective, nothing moving — and
  says which; choose another photo. In practice what passes is water and foliage,
  so pick the opening with that in mind (Alpharetta opens on a lake from the air,
  not on its downtown, for this reason).
- Read the plan's engine and move tally before rendering. Alpharetta as directed:
  17 Ken Burns, 9 DepthFlow, 3 Seedance, 14 different moves, 7 pans.

## 3. Rules the owner set (each one cost a round)

**Pictures**
- **Every spoken line has its own photograph of what it says.** No "related"
  stand-ins (the 70/30 allowance was withdrawn). If no photo exists, source one or
  rewrite the line.
- **One subject, once.** City Hall appeared four times in v1 and three times in v3.
  A subject filed under two POIs (City Hall / Town Center Park) is still one subject.
- **No people at home or as a family**, no children as the subject. Look at every
  frame — the tagger's description ("a sensory path") missed a parent and two kids.
- No storefronts or single businesses, no food or object close-ups, no animals.
- Nothing about safety or crime; no places of worship; culture shows through
  events, places, public art — never through who lives there.

**Words on screen**
- A figure is a **callout over the shot it belongs to** (`stat`, or `count` for a
  trend), one at a time, with its source in small type.
- **Place names are drawn by the card**, top-left, not burned into the film — and
  only for a real named place. No pill on maps, streets, skylines, art, or the
  opening aerial (the card already shows the city's name).
- Figures sit in the band the card leaves free: **55–69 % of the frame height**.
  The card draws its pill and controls over the top 8 % and its name, link and
  progress bar from ~84 % down.

**Facts**
- Every figure has a named source and year; rankings only where a publisher
  made one. Read the primary report (e.g. Patch's write-up of each U.S. News
  list), not directory summaries — they disagree.
- Say where a ZIP crosses a county line. Suwanee's 30024 spans Gwinnett and
  Forsyth: "Around Suwanee" in the film, and the page names which schools are
  Forsyth County.

## 4. Steps for the next city

1. **Row**: insert into `cities` (slug, name, state, county, lat/lng of the town
   centre, `geo_unit_id` = the feed's `city:<slug>` unit), `status = 'inactive'`
   until the film has been checked.
2. **Research → profile**: write `scripts/admin/city-profiles/<slug>.json`
   (rankings, compare-vs-state, history with short labels, growth series, schools
   by level, getting around with drive minutes, planning, sources). Validate with
   `pnpm city:profile <slug> --check`.
   - census.gov (QuickFacts and the API) and usnews.com refuse scripts from here.
     ACS 5-year figures: MMCG Analytics / Data USA, which name the vintage. School
     ranks: Patch's write-up of each U.S. News list; usnews.com pages via search.
     Drive times: Google Routes (`computeRoutes`, `BEST_GUESS`, a weekday 10:30 and
     7:45 departure) — `PESSIMISTIC` overstates them by a third.
3. **Pipeline photos**: `pnpm tour <slug> --city` (research → resolve → photos).
   Then check every resolved place is IN the city: Johns Creek's research returned
   Suwanee's Town Center Park and Peachtree Corners' Forum. Reject those, single
   businesses and dog parks at the place level (`city_pois.status = 'rejected'`)
   before topping up, so no photos are fetched for them.
4. **More photos** — the pipeline's ~40 are never enough (Suwanee: ~10 usable subjects):
   - `pnpm city:photos <slug> topup` — up to 10 Google photos per place;
   - `pnpm city:photos <slug> place "<name>"` — schools, colleges, new parks, the
     town centre; refused if it resolves >15 km away;
   - `pnpm city:photos <slug> commons-search "<query>"`, then `commons "<label>" "File:…"` —
     public domain / CC0 / CC BY only (share-alike is refused: a film is a derivative work).
   - Then `pnpm tour <slug> --city --steps tag` (the filter runs at the end of tag).
   - **Verdicts are the city's own** (phase343): filter, plan and the review page
     at `/admin/pipeline/city-tours/<id>` read and write `city_poi_photos`, never
     the shared `poi_photos.status`. What communities and other cities decided is
     shown under each row as a reference, not applied. The ⚖ button rejects a
     photo EVERYWHERE and is for legal reasons only (licence, likeness, fair
     housing); any other "no" is the X, for this city.
5. **Pick photos by eye** from a contact sheet; write `film.lines` naming photo ids,
   `label` only for real places, `chapter` per line, callouts per §3.
6. **Storyboard first** for any new shape of film (a playable HTML page on
   percho.co/demos). Suwanee's two rejected films were made without one.
7. `pnpm city:profile <slug>`, then `pnpm tour <slug> --city --steps plan,generate,assemble`.
   The plan step refuses a line whose photo the city does not hold or has rejected,
   and stamps the film's photos `approved` for the city (any other approval goes
   back to pending) — so the review page's Approved section IS the film.
8. **Check the cut** frame by frame against the card's chrome zones before telling
   the owner; check the feed and `/api/mobile/city/<slug>` serve it.

## 4.5 The page after the film (owner 2026-12-06, Suwanee — phase713–717)

A city's film no longer ends on its name card. The phone stops it just before
the card and draws a page: **Highlights / Map / Tools**. The same page ends a
community's film. Every rule below is something he said on his phone; the
design he picked from is `/demos/suwanee-city-ending-v1` and
`/demos/end-page-buttons-v1`.

**The order of the film**
- No two cities share an order of sections (「叙事顺序不要同质化」). Before writing
  a script, list the orders in use and take one nobody has — and take it for a
  reason in THIS city's opening claim. Suwanee: Overview → Life → Schools →
  Homes → Commute, because its claim is the downtown it built. As of
  2026-12-06 Alpharetta, Cumming and Johns Creek still share Overview → Schools
  → Homes → Commute → Life; each changes when it is next cut.
- The film needs no closing beat: the page is the ending.

**Highlights**
- A city's are the places INSIDE its limits (`cities.boundary`), in the order
  Outdoors, Things to do, Eat & drink, Shopping, Groceries & errands, Schools.
- They include the places the film shows, first in their kind (「都要包含影片里的
  内容」) — a city's best-known places are the ones its film uses; left out, the
  page was nineteen shops. The film's places are kept whatever the cap and
  wherever they are (its schools sit outside the limits).
- After the film's come the places research named, in its own order (a
  community's: nearest first), and only then the ones a map search filled, best
  known first (owner 2026-12-27, 「好」; `lib/communities/named.ts`). A chain is
  last among its own of the three.
- No title and no count over them (「有必要写出来30 places in suwanee吗？」).
- Distances are from downtown, said ONCE at the top, never on every tile.
- Everyday stores stay — a buyer asks whether there is a Home Depot — listed
  after the rest of their kind.
- Every place carries one sentence (`pois.note`), written once and kept on the
  place.

**Map**
- A switch at the map's top right: **City | Region**, City first.
  City: the limits and the places, framed to the limits. Region: the limits and
  the places the page times a drive to (`gettingAround`: downtown, the airport,
  Buckhead, Perimeter, MARTA), each a dot with its NAME — no drive times, no
  rows of them under the map (「写字太乱了」, 「图就够了」).
- No heart: the limits are the city (「边界就够了」).
- One frame holding downtown Atlanta AND the city's places does not work: the
  city is a few points wide and its pins pile up. That is why there is a switch.
- A `gettingAround` row is drawn only if its name has a point in
  `lib/cities/region.ts` `ANCHOR_POINTS` — add the point when a new city names
  a new place.

**The two buttons** stand at the card's foot, side by side, and stay there while
the photos pass behind them (owner 2026-12-26, "A" off `/demos/last-page-v1`;
over the tabs until then): "Explore this city" (filled), "Communities in this
city". No name in them: a long one shrank the words (「不要写名字了 太小了」), and
"Explore" and "Communities" alone said too little (「explore什么不明确」).

**A place tapped** on the page goes to the map: the community (or the city) and
the place both in view between the title and the card at the foot, which holds
one sentence. The card tapped, or pulled up, opens: the communities near it with
their median prices, on the map too, and one button to Google (owner 2026-12-27,
of `/demos/last-page-v6`: 「要直接跳转地图上相对community的位置和底部的一句话介绍 点击
框框再出communities near and google direction」; it had been one sheet over the
page). Nothing of Google's is copied into it but the rating on one line: no
photographs to page, no address, no count of reviews.

**Tools** lead Schools with GreatSchools and Community with Nextdoor.

**A community's page** follows the same rules where they apply — the film's
places in the rows, no title, the two buttons ("Explore this community" /
"16 homes for sale"), each tab scrolled on its own — with one difference: nothing
of the community's own (its clubhouse, its pool) is in the rows or on the map
(「不要在小区内部的」). The page is what is AROUND it.

**Steps for a city** (after its film's script is settled):
1. Limits: `curl` the city from Nominatim (the command is in the header of
   `scripts/admin/city-around.ts`), then `pnpm city:around <slug> --limits <file>`.
   It stores the limits, links the library's pictured places inside them and
   writes the missing sentences. No Google call; one model call per sixty places.
2. Check `gettingAround`'s names against `ANCHOR_POINTS`.
3. `pnpm tour <slug> --city --steps plan,generate,assemble` — the worker cuts the
   whole film and the body (no end card). Lines that did not change are not
   voiced again.
4. Read the answer before switching it on: `fetchCityAround` against production
   — the rows, a sentence on every place, the photos open.
5. Add the slug to `AROUND_CITIES` (`lib/communities/around.ts`). This is what
   hands the card the body cut, so it goes in only when the app on phones can
   draw the page.
6. Put the 30 photos on one sheet and look at them before telling him.

## 5. Costs and limits

- Suwanee's film used **no new paid AI motion** (Seedance): only the free engines
  plus five Seedance clips bought earlier for communities. Ask before paying.
- Google Places photos and searches: a couple of dollars at list price for a city.
- Narration TTS: each Gemini TTS model allows **100 requests a day**; one line is
  one request. The worker falls back through three models (≈300 lines/day) and
  voices a whole film on one model. Never voice storyboards.
- A city film assembly takes ~4 minutes; clips render on the Mac mini workers.

## 6. Mistakes not to repeat

- Telling the owner a cut is ready without looking at its frames.
- Assuming one successful TTS request means the daily quota has reset — wait for two.
- Reading a page's data through Next's fetch cache (`createAnonClient`): an edited
  profile 404'd because the cached copy no longer fit the schema. Use the uncached clients.
- Before redoing work on feedback, check WHICH version the owner saw (the app's
  `mobile_events` timestamps) — one round of feedback was about a build he
  reviewed before the fix went live.
- Running `biome --write` on a whole folder: it reformats unrelated files.
- Planning without reading the plan's warnings: a photo with a paid Seedance clip
  plays for a fixed 4 s, so a longer line over it runs late — give that line a
  second photo. The CLI now prints the warnings.
- A single Ken Burns shot of 9–10 s (one line, one photo): give a long line two
  photos so the cut stays at 3–5 s.
- Citing a ranking without checking for a newer edition: Johns Creek's film says
  U.S. News ranks it the best place to live in America — true of the 2025–26
  list; the 2026–27 list (May 2026) has it #5. Search "<publisher> <next edition>
  <city>" before using any ranking, and say the edition in the callout. Fixed in
  phase355 ("first in Georgia and fifth in America"). The same pass found the
  elementary and middle lists had turned over too (U.S. News 2027, October 2026):
  school ranks go stale every autumn, so recheck every school on a recut.
- Picking a photo from a landscape contact sheet: the film crops to 9:16. An
  office behind trees became a forest; a library sign became half a word. Judge
  the centre third of a landscape photo, not the whole frame.
- A Homes line over a road, a lawn or a tree (phase355, both recuts' first
  assemblies): Google's photos of a subdivision are its pool, its sign and its
  landscaping, and a "residential street" from Commons crops to the trees between
  the houses. Houses come from an aerial (a builder's or a club's), an apartment
  building's own listing, or a golf course with the houses above it. Check that a
  roof is in the 9:16 crop before writing the line.
- Trusting `city:photos place` to find what was typed: "Shadowbrook at Town
  Center" (townhomes) resolved to Shadowbrook Church. Read the name it prints, and
  reject the link when it is the wrong place — a place of worship is never used.
- Shipping a phone UI change and waiting for feedback without knowing which build
  the owner has: a production TestFlight build never receives new screens. See
  the memory note on builds; say it when a production build is uploaded.
- Marking three Seedance shots without checking for cached clips: photos shared with communities may already have one, and cached clips count toward the three (Cumming: two cached, so one new). Query `photo_clips` for the film's photos first.
- Assuming a top-ranked school has a photograph: Daves Creek Elementary (#6 in Georgia) has none on Google or Commons, and neither do two other Forsyth elementaries. Check photos before building the Schools lines around a rank; a school without one goes on the page with a note.
- Drive times asked for a Friday: Google Routes returns a Friday 7:45 departure within minutes of mid-morning. Ask for a Tuesday–Thursday (Sugar Hill: 56 min on a Friday, 83 on a Thursday).
- Planning to 1:59: the assembly adds about 2.5 s (the end card less the crossfades). Plan to 1:56 or under.
- One wrong file name in a `commons` call adds nothing at all — check the count it prints.
- Check the schools' photos before choosing the spine (phase358): run `city:photos place` for every school first. Buford's had them, so schools could be the hero; Cumming's and Sugar Hill's best schools had none.
- Downloading the film the moment the assembly says `ready`: the stream can 404 for a minute. Retry.
- Writing a line before knowing a photo exists for it: Medley (Johns Creek's new
  district) had only a restaurant front with people in it, so it is on the page,
  not in the film. Look at the contact sheet first, then write.
