# The versions before launch

On 2026-12-28 every prompt and rule set of the content pipeline began again at
version 1 (phase1390; owner: 「所有版本都变成v1 都是在正式推广前」). What each track
asked that day is its version 1, in `apps/web/lib/content/versions.ts`. This
page is what the numbers were before it: when each began and what it changed,
as `versions.ts` held them until then. Nothing reads this page.

A place made by one of them stands on 0, "older" on /review, and the number it
had then is kept on its stamp (`content_stamps.was`), so "which films were
researched by the old 4 or 6" can still be asked:

    select place_id from content_stamps
     where track = 'research' and was in (4, 6);

A track that only ever had one version is not listed; its number did not change.

## `research` — Research: the places a community’s film tells

All eight are version 1 since phase1420 (owner 2026-12-28: 「调研全部归成v1」).

- **1** · 2026-08-19 · `a7fa3c8` — The first in this form: the community’s own site, then 12 to 15 places nearby.
- **2** · 2026-08-19 · `770b290` — Places with nothing to look at are skipped: waste sites, car washes, bank branches.
- **3** · 2026-08-20 · `cd50429` — Elementary, middle and high school each asked for by name.
- **4** · 2026-08-20 · `d4a222b` — The address of the community’s own site is kept.
- **5** · 2026-12-04 · `39da431` — Up to 25 more places around, for the community’s page.
- **6** · 2026-12-12 · `3cf4a8d` — A full sentence for each of the places around: what it is and what you use it for.
- **7** · 2026-12-22 · `c5832bf` — No chains in the film; the three schools however far they are.
  - reworded 2026-12-23 · `f32d3e8` — The facts began to be asked for inside this prompt (their history: Facts).
  - reworded 2026-12-23 · `4b29ff1` — A fact never calls a school “zoned” or “assigned”.
  - reworded 2026-12-24 · `b5c0685` — A school’s line says what it is and how near, never whom it serves; older lines are cleaned where they are read.
  - reworded 2026-12-25 · `3e7fde3` — The facts asked by a list, up to 5 a side; the age rule of a 55+ community.
  - reworded 2026-12-25 · `b15abc4` — The facts are no longer asked for here: they are an ask of their own.
  - reworded 2026-12-27 · `fd9a7ee` — The age rule of a 55+ community is no longer asked for here: it is one of the facts.
- **8** (now version 1) · 2026-12-27 · `abcad9c` — Put in order as five numbered steps: its own site, the film’s places, the page’s, where it sits, a last pass over every name. The errands the rules refused are no longer asked for the film, and no list of kinds left out. The page’s places are local ones first; of chains only where the weekly errands are done (the groceries, a pharmacy, a hardware store, by branch), no post office, parcel shop, bank or gas station. New: where the community sits — one sentence on what the city in its address hides, and three to five places farther out. Neither is filmed. The search budget is part of the prompt kept.

## `facts` — Facts: how they are asked for and checked

- **1** (now version 1) · 2026-12-27 06:45 · `10a8bba` — The first for production. What a buyer would only learn after six months there: the kind of place decides what is looked for first; four questions (is it mine to use, what a day runs into, what changes in three years, what one can do only here); a fact is written only if it is a surprise, a delight, a dealbreaker, daily or money. Eight a side are asked for, a page prints five. Each fact is then held against its page. A place asked again keeps its newest answer alone.
  - reworded 2026-12-27 08:35 — A line that comes back a word over its 44 characters is printed all the same, up to 56; how often a bus comes, or a road slow at rush hour, is not a drive time. Nothing in the ask changed.
  - reworded 2026-12-27 08:50 — A page prints every fact kept of a side, eight at most, where it printed the first five. Nothing in the ask changed.

## `around.notes` — Places around: the one sentence under each

- **1** · 2026-12-05 — One sentence a resident would say: what it is and what you use it for.
  - reworded 2026-12-06 — A city’s own places are written the same way.
  - reworded 2026-12-24 06:56 · `d2eacad` — A school’s sentence never says whose school it is; older ones are cleaned where they are read.
- **2** (now version 1) · 2026-12-27 07:30 · `851a7a6` — What a buyer could do there, starting with a verb; written from everything on file about the place and read by a second call; no sentence where nothing is known. Not a school’s.

## `place.facts` — A told film’s material: what is found out about its places, and the check of each fact

- **1** · 2026-12-22 20:33 — Two or three facts a place, each with the page it came from; a second run checks every one against its page.
- **2** · 2026-12-23 00:24 — What is asked about the place as a whole follows how the film is told: a community with its own act is asked what the land was, who built it, where its name comes from.
- **3** · 2026-12-23 01:59 — No floor plans, square feet, bedroom counts or permits.
- **4** · 2026-12-23 07:21 — Each fact says what kind it is: history, people, an event, a use, a record.
- **5** · 2026-12-23 17:03 · `472ad40` — What a plan or a zoning case proposed is not a fact of the place.
- **6** (now version 1) · 2026-12-28 06:34 · `229717e` — Not who owns, founded, runs or cooks at a place, nor what a shop or a restaurant was before; what a place was before only where one can still see it there.

## `lines.told` — Lines of a told film: the script, written before the pictures are laid under it

- **1** · 2026-12-22 20:33 — An in-town film told from facts: eight or nine stops, ninety seconds at most.
- **2** · 2026-12-23 00:24 — A community with its own act is told this way too; what a buyer must come away knowing follows the way it is told.
- **3** · 2026-12-23 07:21 — Six ways to tell a film, one chosen for each community; a guide may say how far the nearest school and the groceries are; the writer says what the place turns on.
- **4** · 2026-12-23 17:03 — A community too new to have a story says it is new: a plan is not a place; nobody who was ill or in need is named; no claim to a picture of the community where there is none.
- **5** · 2026-12-24 16:06 — A film of pictures: one every four or five seconds, more stops, a short line where the facts are thin.
- **6** · 2026-12-24 17:52 — Three pictures of a place at most; no more words than the pictures carry.
- **7** · 2026-12-24 22:54 · `0850b27` — No count of stops: the time is the only limit.
- **8** · 2026-12-27 10:36 · `9f6e30a` — Where the community sits is said once, in one sentence of the opening line: the county or the side of town and one or two places by name, the nearest first; miles by road only where we hold the place. No picture of them. For a community whose research has it (research v8); the others are written as before.
- **9** · 2026-12-27 11:20 · `55eb325` — One short prompt for all six tellings. The writer is given the community’s Facts (version 1: every one kept of a side, none that is still to come) and names the facts each line rests on. The film opens and ends on something good; it tells a catch in two lines at most, beside the good thing it belongs to, and leaves the others to the page. The place itself leads, and its own line may run to four or five sentences. About 45 rules where there were about 70: no fixed order of thought and no list every film must cover; a line may take in several stops, and a stop’s pictures may play without words.
- **10** (now version 1) · 2026-12-28 06:34 · `a05137d` — Nobody else’s story: who owns, founded or cooks at a place is not told, nor given to the writer; of a shop or a restaurant neither is how it began or what stood there before. The past is told for what is left of it to see or use today. A place with nothing else to say of what one does there is given its own sentence from the page. A line that tells whose place it is is sent back.
- The track ended on 2026-12-28 (phase1419): a new film’s photographs are chosen first (`pictures.pick`) and its lines are written over them by the prompt a film on show is told again by (`lines.retell`). No film on show stood on it.

## `lines.retell` — Lines written again over a film’s own photographs

- **1** · 2026-12-23 01:59 — New lines over a film’s own photographs, their order kept.
- **2** · 2026-12-23 03:34 — As long as its photographs carry; an opening that is kept stays word for word.
- **3** · 2026-12-23 07:21 — Told one of three ways — a neighbor, a guide, one story; a guide may say how far a place is.
- **4** · 2026-12-23 17:03 — A community too new to have a story says so: a plan is not a place; nobody who was ill or in need is named.
- **5** · 2026-12-24 16:06 · `8d52acd` — Schools no picture shows are named in the order a child goes through them.
- **6** · 2026-12-28 03:06 · `fd158f9` — Told from the community’s Facts over the film’s own photographs, by the told film’s prompt (lines.told v9): the good and the not so good, nothing that will not be so in a year. The first line is two sentences at most and says where the place sits, off the map: its county and the nearest city. Where the photographs stand in parts, one kind of place after another, a line keeps to its part, and the schools are told together, those no picture shows among them. Nothing is searched for: a place is told by what was found out when its film was made. With --regroup the same photographs are first put together by kind, the first one staying first. A board of such a film that is sent back has its marked photographs swapped and is told again the same way.
- **7** · 2026-12-28 03:39 · `e456f62` — Where the place sits is a phrase inside the sentence of the first line that names it, never a sentence of its own; a place outside a city’s limits is said by the side of the city it is on; the first line does not begin “At” or “In” the place.
- **8** · 2026-12-28 05:44 · `6412faa` — Where the place sits is no part of the prompt to itself: how far the centres of the cities round it and of the big city are, and its county, are facts among the community’s own, and the writer is asked only to place it early for a stranger with one or two of them, as it chooses. Every rule and check of v6 and v7 on where is gone.
  - reworded 2026-12-28 05:57 — A line that reads a distance out as a decimal ("one point six miles") is sent back. Nothing in the ask changed.
- **9** (now version 1) · 2026-12-28 06:34 · `54c93d5` — Nobody else’s story, as in a new film (lines.told v10): who owns, founded or cooks at a place is neither given to the writer nor told; the past is told for what is left of it to see or use today; a place with nothing else to say of what one does there is given its own sentence from the page.

## `plan.rules` — A community’s board: which pictures, in what order

- **1** · 2026-08-19 — The first films: acts in a fixed order, a line over each group of shots.
- **2** · 2026-12-22 — Told films: the lines are written first and the pictures laid under them.
- **3** · 2026-12-24 16:10 — A film of pictures: a told film shows many more of them.
- **4** · 2026-12-24 17:52 — Three pictures of a place at most, one every three or four seconds, ninety seconds the only limit on length.
- **5** (now version 1) · 2026-12-24 22:54 — No count of places and none of street pictures: the time is the only limit.

## `curate` — Photo reading as a photo reaches a film: opener or closer, people, signs, pairs

- **1** · 2026-08-17 — The first curator.
- **2** · 2026-08-17 — A school’s or a park’s name on a sign counts as a readable sign; nature and open space told apart.
- **3** (now version 1) · 2026-08-17 · `7917363` — Words stamped onto a photo (a camera’s mark, a date) are found.
  - reworded 2026-12-25 21:50 · `4fba7fc` — No line of narration is asked for with the reading: nothing spoke it. The readings stand.

## `translation` — The four other languages: a film’s subtitles and a page’s lines

- **1** (now version 1) · 2026-12-24 06:34 · `a24d5c7` — As asked when versions began: a film’s subtitles written from the narrator’s whole script, a language at a time, told how many rows there is room for; a page’s lines kept about as long as the English; names left in English.
  - reworded 2026-12-28 08:10 · `f710135` — A board’s lines are put into Chinese too, for the reviewer, before the film is cut. How the app’s own words are asked for did not change.

## `city.research` — Research: a city’s highlights and how its film is told

- **1** · 2026-12-10 19:20 — One question for the whole city: its highlights, each with what the camera should show.
- **2** (now version 1) · 2026-12-11 01:41 · `0e90c18` — It sets the telling too: the hook, the spine, the tone and an opening no other city’s film has.

## `city.facts` — A city’s facts: how they are asked for and checked

- **1** (now version 1) · 2026-12-28 06:15 · `6459af5` — The first for production. What a mover would only learn after six months there, held against the two to four cities beside it, which the ask names first. Nine questions: where life happens, which part of the city to look in (never one subdivision), the lines that cut it, what owning costs against next door, an ordinary week, what one can do here only, three years on, the schools in public figures and in how they work (no word of ours for how good, never which part goes to which school), and where the work is (the large employers by name and number, the industries, how many jobs). A fact is written only if it is a surprise, a delight, a dealbreaker, weekly or money, and does not read as well with the next city’s name in it; chores, small savings, routine rules and one-off disruptions earn none. Eight a side, a school figure and two facts of work where pages give them. Written in plain words by the ask itself; each fact is then held against its page. No crime: the ask writes none. A city asked again keeps its newest answer alone.
  - reworded 2026-12-28 07:45 · `8c6da8c` — Three things that came back from city after city are written only with what sets this city apart: that most residents work elsewhere, that sidewalks stop somewhere, that a city tax comes on top of the county’s. A count or a share more than five years old is not written. A test score carries its two numbers, the school’s and the state’s, and the code puts it under Trade-off when it is under the state’s and under Good to know otherwise, where the ask had chosen.

## `city.profile` — A city’s own figures: rankings, history, plans and schools looked up, and the page’s opening words

- **1** · 2026-12-09 08:30 — Rankings, history, plans, ranked schools and graduation rates, each with its page and the words on it that say so.
  - reworded 2026-12-09 08:53 — Asked in two calls, the place and its schools: one answer had run past its limit.
- **2** (now version 1) · 2026-12-25 19:29 · `c89feba` — A ranking only from a list people have heard of, never a site that scores towns by itself; one item a list, its newest year.

## `city.section` — One section of a city film written again, the rest kept

- **1** · 2026-12-11 17:25 — One section rewritten, the other four kept word for word; two photographs a place.
- **2** (now version 1) · 2026-12-25 18:54 · `b500c2e` — The community films’ picture rule: a picture for every nine words or so, three of a place at most.

## `city.film.rules` — A city’s film: its script and its board

- **1** · 2026-12-11 — One draft written from the photographs there are; no checks after it.
- **2** · 2026-12-13 — The first wave’s rules: no signs or drawings, homes under the Homes lines, an opening on a view of the city.
- **3** · 2026-12-25 18:53 — The community films’ picture rule: three of a place, a picture every nine words or so, no count of lines.
- **4** (now version 1) · 2026-12-25 19:55 — Chapter orders differ again; a line with no photo gets a view of the town; no opening on a school or a hospital.

## `area.research` — Research: a metro area, chapter by chapter

- **1** · 2026-12-24 — Five chapters a family moving there asks about: where to live, budget, commute, costs, life.
- **2** · 2026-12-25 01:55 · `af54977` — Places that show life (a main street, a market, a waterfront), 46 to 54 of them; never a list of highways.
- **3** (now version 1) · 2026-12-28 10:48 · `9f74132` — The parts of the area are the spine: each with its four to eight cities, what homes cost there, its job centres, what rail reaches it, its miles from the core and its school districts; no fact with a figure forced on each part. Schools as how they are run and one same measure of the state’s for the large districts beside the state’s figure, never a publisher’s rank or grade. Work first in the commute chapter: how many jobs and their change in a year, the industries, the largest employers by number. Weather first in Life, five facts at least, with what the normals do not say, in long-run figures. A typical home from the Census Bureau, never one sale. The area counted as the Census Bureau counts it; the yearly home tax in dollars. A page for one home or a site that scores places is no source, by code; every fact and school figure is then held against its page, and what a page does not say is not given to the writer.

## `area.script` — A metro area film’s script: its lines and the photographs under each

- **1** · 2026-12-25 00:33 — Five chapters in twelve lines, three photographs a line.
- **2** · 2026-12-25 01:55 — Thirteen lines, five for where to live: each part told by what it is like there; only its good pictures, their marks shown to the writer.
- **3** · 2026-12-25 04:28 · `5746560` — Unhurried: twelve lines of one thought each, 150 to 165 words, no more figures in a line than it has photographs.
- **4** (now version 1) · 2026-12-28 10:48 · `c2f0951` — Fourteen lines from the research of phase1407. Five for where to live: two of them the public schools — how they are run, then the two or three districts whose figure of the state’s measure is highest, beside the state’s, never a rank and never a district under the state’s figure. The commute chapter opens on the work: how many jobs, the largest industry, the two largest employers. Three for Life: two of weather (the summer and the winter; then what the averages do not say), one of weekends. Each part is told with what the research weighs of it: home values, job centres, rail, miles from the core.

## `area.film.rules` — A metro area’s film: its script and its board

- **1** · 2026-12-24 — Five chapters by the city film’s pipeline.
- **2** · 2026-12-25 01:58 — The places of its cities’ films are lent to it; good pictures only; thirteen lines.
- **3** (now version 1) · 2026-12-25 04:32 — Unhurried: each picture held 3.3 s or more, every figure said gets its card, no sideways photo.
