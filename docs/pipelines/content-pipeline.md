# The content pipeline — metro area, city, community, home

How every part of a place's content is made, by whom, in what order, and what
a change to it touches. The table itself is code
(`apps/web/lib/content/parts.ts`); this page is how to read it and why it is
the way it is. The rules are in CLAUDE.md §11. Read both before changing a
step.

Written 2026-12-25 from an audit of main `e871ca71a` (phase1302). The audit's
notes are at the foot.

## The four layers

A change to content names its **part**, and every part has a **layer**: what
making it again touches. A redo never reaches a layer above its own.

| Layer | Parts | What a redo does |
|---|---|---|
| page | facts, a city's own figures, the page's figures and links, places around, translations, the cover | The page is written again. No film is touched, nobody reviews. |
| lines | narration and cards, voice, music, the cut | The photographs and their order stay; the film is voiced and cut again. |
| pictures | finding and fetching photographs, reading them, the board, the shots | A new board, and a person's pass on /review. |
| research | which places a film tells | The film is made again: for a new place, or one the owner names. |

These are the owner's own rulings made structure: a redo of the lines keeps
the photographs (2026-12-22), a passed board is never planned again
(2026-12-22), a page's gaps are pipeline work (2026-12-02).

## The steps, in order

`pnpm tour <slug> [--city | --area] --steps …` runs them
(`scripts/admin/run-community-tour.ts`). "By" is who does the work: every job
a model does with words is the Codex plan's; the photo model reads
photographs; the voice model speaks; the rest is the map, the Mac or plain
code.

| # | Part | By | Community | City | Metro area | Layer |
|---|---|---|---|---|---|---|
| 0 | Choosing what is next | code | FMLS sold volume, one ranking | FMLS sold volume | the Census list of metro areas | — |
| 1 | Research: which places, what angle | Codex | `research` | `research` | `research` | research |
| 2 | Facts, and which of three heads each is drawn under: Perks, Good to know, Heads up | Codex | `facts` | `facts` (after `profile`) | `facts` | page |
| 3 | A city's own figures | Codex, Census | — | `profile` (first of all, the links and limits its page has to have) | — | page |
| 4 | Finding each place on the map | Google Maps | `resolve` | `resolve` | `resolve` | pictures |
| 5 | Photographs | Google, own sites, schools, listings | `photos` `ingest` `listings` `schools` | `photos` `commons` `ingest` `listings` | `photos` `listings` | pictures |
| 6 | Reading each photograph as it comes in | photo model | `tag` | `tag` | `tag` | pictures |
| 7 | More pictures searched for; one scene once | Codex, Maps | — | `shots` `fingerprint` | `fingerprint` | pictures |
| 8 | Places around, each with a sentence | Maps, Codex | `around` | `page` | — | page |
| 9 | The board: which pictures, in what order | rules, Codex, photo model | `plan` | `plan` | `plan` | pictures |
| 10 | The lines: narration and cards | Codex | `plan`, `retell` | `script`, `cards`, `section` | `script` | lines |
| ★ | The board is reviewed on /review | a person | | | | |
| 11 | Each photograph made a shot | the Mac | `generate` | `generate` | `generate` | pictures |
| 12 | The page's figures, links and cover | code; Codex for links the code's tables lack | `explore`, `page` | `page`; its links in `profile` | — | page |
| 13 | Voice, music and the cut | voice model, the Mac | `assemble` | `assemble` | `assemble` | lines |
| 14 | The four other languages | Codex | with the cut and the page | with the cut and the page | subtitles | follows |
| 15 | On show | code | by the pass | by the pass | never (off air) | — |

At every level the photographs are chosen first and enlarged after
(phase1550): `plan` counts each as large as it will be
(`lib/poi/enlarged-size.ts`), then asks the render workers for the ones the
film shows and waits for them, so its board is looked at and its clips are cut
from the large files. `tag` sends ahead only those with words or a map pin to
take out. A photograph with a photographer's name or another firm's mark on it
is refused there, for every film and page (phase1594, `ai_tags.signed`): a name
is never painted out.

A city's film is told from its Facts too (phase1403, `city.script` version 2):
`script` reads `city_facts` as its page prints them, less what is still to
come; at least half its lines tell one, each in the section it belongs to, and
each line keeps the facts it rests on (`film.lines[].facts`). Before it writes,
the photographs it is offered are read for their VIEW — where each was taken
from, its light, what fills the frame, whether it could open a film
(`lib/poi/photo-view.ts`, track `tag.view`): a short read of its own by the
photo model, kept on the photograph (`ai_tags.view`). Code chooses the opening
by those answers and tells the writer; a place's photographs are offered
outside before a room and light before dark. A city's research finds the
places and the direction and no longer the telling: the same version 1, a
wording of it.

The sites a page links out to (Redfin and the homes sites with it, the city's
and the county's own, property records, the school district) stand in tables in
the code for the places filmed before 2026-12-30
(`lib/communities/local-links.ts`). For a city or a county the tables have no
row for, the pipeline looks its pages up once and keeps them in `place_links`
(phase1499, `lib/communities/find-links.ts`, track `place.links`): a city's at
the start of `profile`, which stops there when its page would still not be
whole, so nothing is fetched, paid for or cut for a film that would be kept off
show; a community's as its page is written, told and not held. Nobody adds a
row for a new place.

A new community film's photographs are settled before a word of it is written
(phase1419), as a city's never are and a film told again always were. `plan`
offers a place's strong pictures less the upright, the rooms and the dark ones
where it has three better (`plainest`), and less what came with a home for sale
and shows the town, a public park or lake, or one home's own yard
(`elsewhere.ts`); one ask chooses among them
(`pick-pictures.ts`); they are put together by kind (`regroup`); the places
shown are looked up, no others; and the lines are written over them by the
prompt a film on show is told again by (`tellOver`). A film sent back on
/review has the marked pictures swapped and is told the same way.

It is written from its Facts (phase1347):
`plan` reads `community_facts` as they stand that day — the newest answer, less
what a reviewer marked and what is still to come (`tour-steps/own-facts.ts`) —
and each line keeps the facts it rests on (`narration.segments[].facts`). It is
a reading, not a tie: facts asked again later change no film (§11 rule 1), and
which films tell a fact that has since gone is a read of what the lines kept.

### A place with no film

Its card is one photograph (`card:rows`, `card:photos`); its page is whole all
the same: everything a filmed place's has but the film. A city's and a metro
area's are kept so by one command, which `com.percho.basic-pages` runs on the
Mac every six hours (phase1690):

    pnpm --filter @percho/web card:pages [--level city|area] [slugs…] [--report]

It finds the steps each place owes (`lib/basic-cards/page-parts.ts`), runs them
in order, and reads the page a buyer gets.

| City | From | | Metro area | From |
|---|---|---|---|---|
| `schools` | Georgia's scores, by the district the town is in | | `figures` | Zillow, the Census Bureau, NOAA; again every 30 days |
| `hazards` | FEMA; places near by from OpenStreetMap | | `costs` | the Census Bureau; one study of every state for income tax, one for insurance |
| `basics` | the Census Bureau, Georgia, OpenStreetMap; one search for what is next | | `crime` | the FBI's yearly files, a dot a city |
| `facts` | the Facts ask, and its check | | `parts`, `facts` | one search for where to live; the Facts ask, and its check |
| `work` | the Census Bureau; employers out of the Facts, or one search | | `work` | the Bureau of Labor Statistics; job centres out of the Facts |

What was done stands on the place's row, `page_data.page`: the day each step
ended well, and the sections the page still has nothing for. So a blank is
known, not asked for again every run: a small town's own police report no
figure, and a name only the post office uses has no medians. A step whose
source did not answer is not written down, and the next run does it. A place
nobody publishes figures of (Ellenwood, Rex) has its ZIP code's, said with the
ZIP's number.

A **home** is not in the table: nothing of a home is made by a model.
`refresh-fmls-listings.ts` brings the homes of filmed communities in, for sale
and under contract, every five minutes, the phone plays the photographs of
those for sale, and a weekly job (`build-community-facts.ts`) counts them into
a community's and a city's figures and into what Search finds a community by.

## Versions and stamps

- `apps/web/lib/content/versions.ts` — a **track** for every prompt and rule
  set: numbered versions, when each began, what it changed (English and
  Chinese, as /review prints it).
- `versions.test.ts` holds each prompt track's newest version to the prompt
  asked today. Change the wording and it fails until the new wording has a
  row. Every prompt has a track (phase1310): the test reads every file that
  sends one — through `runCodex`, `askWords`, `askJson`, `askLong` or
  `geminiGenerate` — and fails on a file its table (`ASKS`) names no track
  for. A step that begins to ask gets a track, a prompt builder the test can
  import (a function, not a template inside the call), a sample in
  `ASKED_TODAY`, and its line in `ASKS`.
- `content_stamps` — one row each time a part is made for a place: level,
  place, track, version, model, run. Written by the runner as a step ends
  (`stamps.ts`): every track of the step's part, or — where the part names
  them a step (`stamps` in `parts.ts`) — that step's own. A step that cannot
  tell what it did leaves the stamp to the code that asks: a community's
  facts, its film's place facts and lines (`plan` writes a told script, lines
  over a cut that is kept, or no line at all), the scenes (asked only where a
  place has three photos), the other languages (`translate-app.ts`, for the
  places whose words it wrote).
- What was made before stamps were kept gets a version from when it was made
  (`versionAt`): 0 when that is before a track's first version.
- A community film on show stands on the one script its own run was last
  written by: told new, told again (`retell`) or a line a section.

"Which places are behind version N of part X" is a read of the stamps. The
redo is that part, for those places.

A version is a change that makes the part come out otherwise. A wording that
asks the same of the part — it moved something to a step of its own, or
tightened a rule that is also held where the part is read — is kept under the
version it belongs to (`same` in `versions.ts`) and is no version. So a place
below a track's newest version is always a place whose part would come out
otherwise today. How a level's facts are asked for and how they are put in
plain words are one track (`facts`, `city.facts`, `area.facts`).

Every track began again at version 1 on 2026-12-28 (phase1390), before anybody
was invited in: version 1 is what was asked that day. What was made before it
was made by a draft and stands on 0, "older" on /review; the number it had is
kept on its stamp (`was`), and what those numbers were is in
`versions-before-launch.md`. A track whose version 1 is only the ask as it was
found when versions began (`asFound`) has no known older one: its 0 is not
behind. The number a kept photo reading carries
(`poi_photos.curator_version`) is not one of these and never moves with them:
it says which readings may be used again.

A metro area's facts are not made from the city's ask (phase1399): they serve
the two things a mover decides, whether to move here and which side to live
on, in eight groups that are each always answered (weather, costs, work, life;
sides, homes, getting about, schools), by one test — could it change the
decision to move, the budget, or where they look; `metro_area_facts.topic`
holds a fact's group.

A metro area's research (phase1407) has its parts as the spine (cities, home
values, job centres, rail, miles from the core, school districts), schools are
told by one measure of the state's, work comes first in the commute chapter
and weather first in Life, and every fact is held against its page before a
script is written from it; its script tells fourteen lines from that.

/review's "To make" queue is the
table of all this: the places and where they stand, the pipeline with its
versions, and every version with how many places stand on it.

## Changing something

1. Name the part and its layer. If it is not clear which part a change
   belongs to, the change is two changes.
2. Try it on a few places with nothing written, the same ones before and
   after. Show the owner both when a buyer would see the difference.
3. Add the version row. New content is made with it from then on.
4. Places already made stay as they are until the owner orders that part
   again — count and price first.

## What the audit found (2026-12-25)

Kept here because each item is a reason for a rule above; the phases that
mend them are in DEVLOG from phase1302 on.

**Who does the work.** Research, facts, lines and translation were on the
Codex plan at all three levels. Jobs with words still on a paid model: the
sentence under a place on a page (`around.ts`, `city-around.ts`), a line said
again without a removed place (`film-recut.ts`), a music track's title
(`lyria.ts`), the retired city story step, and a community's `research` and
`plan` when started from the admin page, which then ran on Vercel with Gemini.
`codex-only.test.ts` listed them; phase1305 and phase1312 moved them all, and
the test now lets no file reach a paid model but the ones that read
photographs, speak or make music.

**Facts.** Asked only inside the research step, so a community researched
earlier and taken to a board later was never asked alone; a failed ask was a
line in a log; the page's gate did not look for facts; a city and a metro area
had no such part.

**Versions.** Only a community's research had them. Everything else had a
date at most, and a city's run is used again for a re-telling, so its dates do
not describe the film on show.

**Coupling.** A city's script was written onto the live row before any
review, and planned again after the pass. The four inputs of a community's
page (safety, highway, values, commute) were uncommitted files in one
checkout. A shot's clip is one row a photo and engine, shared by every film.
The same step is separate code at each level in nine places, so a rule
reached one level at a time.

**State that day.** 547 communities and 55 cities on show, two metro areas
off air. Research behind the films on show: v4 62, v6 196, v7–v10 289, none on
v11 or v12. 539 of 547 communities had facts. 1,304 communities researched and
waiting for a board.
