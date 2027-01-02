# Percho — repository map

One page, one job: tell you which folder a thing belongs in, and where to look
when something breaks. If a folder's actual contents stop matching its row
here, one of the two is wrong — fix it rather than adding a special case.

Companion docs: [`CLAUDE.md`](CLAUDE.md) is the rules, [`DEVLOG.md`](DEVLOG.md)
is what happened, [`RELEASE.md`](RELEASE.md) is what shipped. This file is what
*exists*.

---

## The shape of it

A pnpm workspace with two apps, one shared package, and a set of out-of-band
workers that do the heavy media work off the request path.

```
                    ┌──────────────────────────┐
   agents ─────────▶│  apps/web  (Next.js 14)  │◀──── buyers (browser)
                    │   site · admin · API     │
                    └────────────┬─────────────┘
                                 │
                    ┌────────────▼─────────────┐
                    │  Supabase (Postgres+RLS) │◀──── apps/mobile (Expo)
                    │  storage · edge fns      │
                    └────────────┬─────────────┘
                                 │ polls job tables
                    ┌────────────▼─────────────┐
                    │  scripts/*-worker        │
                    │  render · seedance       │  (Mac mini, not Vercel)
                    └──────────────────────────┘
```

The web app never renders video itself. It writes a row to a job table
(`generated_videos`, `photo_clips`, `ai_tour_videos`, `tour_assemblies`) and a
worker outside Vercel picks it up. Anything slow lives behind that boundary.

---

## Top level

| Folder | Responsibility |
|---|---|
| `apps/web/` | The web side. Next.js 14 App Router — the public site, the admin pipeline console, and the HTTP API the iOS app reads. The buyer pages and the agent dashboard it once had were removed in phase816; that product is the iOS app. |
| `apps/mobile/` | Buyer-facing iOS app. Expo + expo-router. Reads the web app's `/api/mobile/*` routes; owns no schema. |
| `packages/shared/` | Types, constants and pure logic both apps must agree on — the homes compare's table and take (`compare-table`, `compare-take`) and the priority and review-dimension modules they read are here from phase311, when the web drew the same compare; the community side-by-side's rows are the phone's own since phase1210 (`apps/mobile/lib/community/compare-rows.ts`). The app's words in Chinese, Korean, Spanish and Vietnamese are here too (phase1123): `lang-words/` is the dictionary, keyed by the English line, and `lang-tx.ts` looks a line up in it. The only cross-app import. Keep it dependency-free, and import a module by subpath (`@percho/shared/types`) — there is no barrel. |
| `scripts/` | Everything that runs outside Vercel: long-running workers, one-shot pipelines, admin utilities, prototypes. |
| `supabase/` | Schema source of truth. Migrations, RLS policies, edge functions, local config. |
| `docs/` | Reference material a human reads. Not process logs — those go to `docs/archive/`, which also collects finished prototypes and campaigns. |
| `brand/` | Design **source** — the upstream Phosphor font, the 14 chosen SVGs, the glyph selection. Never shipped; `scripts/icon-fonts/` subsets it into the app's fonts. |

**Three places hold files that look like "assets", and they are not
interchangeable:** `brand/` is design source that is never served;
`apps/mobile/assets/` is what Expo bundles at runtime (its location is fixed by
convention, and the fonts in it are build output of `scripts/icon-fonts/`);
`apps/web/public/` is what Next.js serves over HTTP. Renaming the root folder
to `brand/` in phase54 left exactly one folder called `assets`, so the name now
means one thing.

Root files: `CLAUDE.md` (rules for agents), `DEVLOG.md` (current week;
older weeks and months in `docs/devlog/`), `RELEASE.md` (non-technical changelog),
`biome.base.json` (lint rules both apps extend).

---

## `apps/web/app/` — routes

App Router. A folder here is a URL unless it is parenthesised (route group,
no URL segment) or underscored (private, never routed).

| Folder | Responsibility |
|---|---|
| `(site)/` | The public site (phase811): what a visitor who is not in the iOS app reads. Four tabs, each a page — `buyers/`, Agents (`/`, where the address lands since 2026-12-29, and `agents/`: one component, `_components/AgentsPage.tsx`), `builders/`, `about/` — the legal pages (`privacy/`, `terms/`, `fair-housing/`, `contact/`, `credits/`), and a place's own page: a neighborhood `c/[slug]`, a city `city/[slug]`, a home for sale `v/fmls/[sourceId]` (phase815; these draw the same data the app's pages read, and the homes carry FMLS's disclosures); and `login/`, which nothing links to — it is how Percho's own team reaches `/admin`; anyone else who signs in lands on `welcome/`, which points at the app (`lib/auth/after-sign-in.ts`; sign-up and password reset are in the app only since phase820) — all under one bar and footer (`layout.tsx`) and one stylesheet, `site.css`, scoped to `.site` so it reaches nothing else. White and one green, the app’s look — since phase1033 also the palette of `globals.css` and the Tailwind tokens, so the admin console matches it. The pages read `lib/site/data.ts` and `lib/copy/site.ts`; their pictures are in `public/site/`. A tour plays in the page where it stands (`_components/TourFrame.tsx`), never over it. The Buyers page is a sample of Percho, not a catalogue: it names a few tours in `lib/copy/site.ts` and neither counts nor lists what the app holds (phase818). The Agents page prints three counts, read and rounded down (`lib/site/figures.ts`), and takes an agent's email address (`agent_signups`, by `/api/site/agent-signup`; listed at `/admin/people/signups`). A visitor's `?s=` is kept for the tab and carried on to every app button and that form (`_components/channel.ts`). |
| `watch/` | What a link shared from the iOS app opens (phase336): `watch/c/[slug]`, `watch/city/[slug]` — the film alone, full screen, and one button to the app. No site chrome. `watch/home/[id]` (phase404.12) is the same for a shared home, with the FMLS number, brokerage and disclosure under the button; unlisted and not indexed — the one page that shows a home while `LISTINGS_ON_WEB` is off. |
| `p/` | An agent's Community Picks as the client opens the link (phase888): `p/[code]` — the agent's card, the list's communities with their tours played in the page, the Active homes in budget under each, a heart / pass / note per community and a box to follow the list by email. No account, no site chrome, not indexed; the code is the right to see it. Its routes are `api/picks/[code]/*`; the agent's are `api/mobile/agent/picks*`; a signed-in buyer's lists, found by their email, are `api/mobile/picks` (phase912). `?preview=1` is the agent's own look: nothing is recorded. |
| `admin/` | Internal pipeline console — POI review, video jobs, BGM, tour runs. Gated by `is_admin`; not a customer surface. `fmls/` (phase666) is the FMLS market explorer — five years of sales sliced in the browser from one prebuilt file; see `lib/fmls-stats/`. `people/` (phase1264) is the buyers and the agents, together and one by one, and the pages made for one buyer; its reads and arithmetic are in `lib/usage/`. `leads/` (phase816, from the old dashboard) lists the tour requests the app's "Request a tour" sends to the signed-in admin's agent account. The console has its own bar (`_components/AdminNav.tsx`) and is the only thing behind sign-in on the web. `/review` (`app/review/`) is outside `admin/`, with a gate of its own for reviewers; it is the console's one page in English or Chinese, as the reviewer picks (`words.ts`, phase1272). |
| `api/` | Route handlers. `api/mobile/*` is the mobile app's contract; `api/admin/*` requires `requireAdmin()`; webhooks verify signatures before doing anything. |
| `_components/` | What more than one route subtree uses: `nearby-panel/`, the POI-triage panel of the admin's community-nearby page; `FmlsListingTag` / `FmlsDisclosure`, what FMLS asks to see beside a home, drawn on the site's pages and on `watch/home`; `attach-hls.ts`, the one way a `<video>` is pointed at a Stream manifest. |

**Where does a component go?** Used by one route subtree → that route's own
`_components/`. Used by several → `app/_components/`. There is no third
option; a top-level `components/` folder existed until phase51 and was
removed precisely because it gave the same answer twice.

---

## `apps/web/lib/` — logic

No React in here. If it renders, it belongs in `app/`.

| Folder | Responsibility |
|---|---|
| `supabase/` | Client construction and generated types. `server.ts` gives you `createClient` (anon + RLS, cookie-bound), `createServiceClient` (bypasses RLS — see CLAUDE.md §3), `createAnonClient` (for `unstable_cache`) and `createUncachedAnonClient` / `createUncachedServiceClient` (Next's fetch cache off — read the note there). Every one returns `TypedClient`: `@supabase/ssr` 0.5 resolves tables to `never`, so the cookie clients are typed once at the factory — never cast a client to `any` at a call site, that is how dropped columns stayed queried for months (phase306). `paginate.ts` is `readAllPages`, for any read that must see more than PostgREST's 1000 rows. `rows.ts` projects row types from `database.types.ts`; never hand-write a row shape. |
| `poi/` | The largest subsystem: points of interest and the videos built from them. Discovery via Google Places, photo fetch, vision tagging, narrative, and the community-tour orchestrator. See its own section below. |
| `feed/` | Deciding what a viewer sees and why — browse cards, community pools, highlights, the reasons shown under a card, neighborhood scores, geo units. Read-heavy, no writes. |
| `communities/` | Community as an entity: list queries, detail projection, cover/logo resolution. `summaries.ts` (phase1595) is many of them by id, as Saved writes each; the homes' is `listings/summaries.ts`. `photos.ts` is the page's Photos wall (phase572): the film's photos, then the ones a person chose that the film left out — read its header before widening the set, `poi_photos.status` does not mean what it looks like. `naming.ts` holds the de-duplication and humanisation rules every bulk creator of community rows must use — read it before adding one. `page-data.ts` (phase1306) is what a page is computed from, kept a row a community and kind in `community_page_data` — the place facts of Safety, county home values, the drive to the highway and to each place of work; the four `import-community-*.ts` write through it and `upsert-community-profile.ts` reads it (they were JSON files on one Mac). The FACTS of a place — Good to know, Trade-off — are here for all three levels (phase1307): `own-lines.ts` is a community's ask and the rules a line is printed by, `facts-check.ts` the check that holds each fact of an answer against its page before it is kept (phase1342: the ask and the check are version 1 of a community's facts, and a community asked again keeps its newest answer alone); `wider-facts.ts` a city's and a metro area's asks, and each level's wording rules (`FACTS_WORDS`); `plain-facts.ts` the two runs that put a fact in plain words, the level an argument; `facts-store.ts` the tables (`community_facts`, `city_facts`, `metro_area_facts` — `FACTS_AT`) and what a page prints of them; `facts-ask.ts` the ask itself, on the Codex plan, once a place (`factsOnce`), and whether a place was ever asked (`factsAsked`). The step that runs it is `lib/poi/tour-steps/facts.ts`. A city's and an area's facts are on /review and on no page yet. |
| `cities/` | A CITY as an entity (phase318–326; its own tables, not a kind of community). `film.ts` is the city film's cut, pure: the script is spoken lines, each naming the photographs (`poi_photos` ids) it is spoken over — one claim, then the proof. Where the script lives is `film-draft.ts` (phase1308, pure; the reads and writes are `tour-steps/city-draft.ts`): the `script` step keeps it on its run (`step_results.script.film`), `plan`, `cards`, `section` and a send-back's swaps change it there, and the city's row (`cities.profile.film`) takes it only when a cut is asked for — on /review, the render after a pass — with the page's fundamentals only when the row has none or the `profile` step was run for that telling. A run from before drafts reads and writes the row as it always did; a re-telling of a film already cut works on a run of its own that carries the first (`retellingRun`), so the run behind a film on show is not written again. Every line has its own photo or the plan refuses; a figure is a callout on its shot (drawn by `scripts/render-worker/callouts.py`), never a frame of its own. A line's clips are timed to the narrator's measured pace; a photo with a paid Seedance clip plays as that clip. The profile's shape is `lib/zod/city-profile.ts` (no safety field, on purpose); rows are written only by `scripts/admin/upsert-city-profile.ts` from `scripts/admin/city-profiles/<slug>.json`. More photos for a hand-made city — Google top-up, extra places, Wikimedia Commons (`lib/poi/commons.ts`) — come from `scripts/admin/city-photos.ts`. Since phase843/846 a NEW city is made by the pipeline: `highlights.ts` is what its research finds and what a script may be written from (kinds, the two research questions, coverage against photos), `photo-pool.ts` the city's usable photos (the community's rules, one copy and one scene per place), `add-city.ts` the row and its limits; the steps are in `lib/poi/tour-steps/city-*.ts` and the flow in `docs/pipelines/city-film-playbook.md` §0. `detail.ts` is what the apps read (phase327): which geo unit plays which city film, and the city page (`GET /api/mobile/city/<slug>`, wire type `@percho/shared/city`) with the film's photo credits. A METRO AREA — the level above a city — is an entity of its own (`metro_areas` and the `metro_area_*` tables, phase1303), filmed the city film's way: `metro-areas.ts` is the country's list as rows (the Census Bureau's 100 largest and the largest of each state they miss, 107; what a buyer reads as its name; what a seed may change), `area-research.ts` its research question, and `area-move.ts` the one-time move of the two areas that were rows of `cities`. |
| `share/` | What a shared link needs on the web (phase335): the `apple-app-site-association` body that hands `/c/*` and `/city/*` to the iOS app, and the metadata — link-card title, line, film frame, Safari's app banner — for those pages. |
| `picks/` | Community Picks (phase888): an agent's list of filmed communities for one client. `rules.ts` (pure: budget, which homes are new, the link's code, the default title), `server.ts` (the reads and writes for the agent's routes, the client's page and its routes), `mail.ts` (the two new-home emails `scripts/admin/notify-community-picks.ts` sends). |
| `messages/` | Messages between a buyer and an agent (phase1137), and the agent's clients. `rules.ts` (pure: a thread's items, who is waiting, which lists and threads are one client), `server.ts` (the reads and writes for `api/mobile/messages*` and `api/mobile/agent/clients*`), `notice.ts` (the words of a push or an email, pure), `notify.ts` (sends it: their phones, else one email until they open the thread; and `tellOpen`, the call that has an open conversation read again at once, heard by `apps/mobile/hooks/use-thread-moves.ts`). A client is an `agent_threads` row; before the client signs in, the name typed on their Picks lists. Two agents have one conversation, where either one's lists go (phase1669). What the app shares with it is `packages/shared/src/messages.ts`, the ready-made questions among it. |
| `listings/` | Listing as an entity: detail projection, the loaders a home's page reads, and `listings-on-web.ts`, the switch for homes on the site. |
| `areas/` | An AREA as an entity — county, city, school district, utility territory — and the numbers attached to one. Reads `area_metrics` (long format: one row per area × metric, each with its source and `as_of`) and joins it to the bundled county shapes in `data/metro-county-shapes.json`. The lens definitions themselves live in `packages/shared/src/lenses.ts` because mobile is the primary consumer; read that file's header before adding a dimension, especially the recorded reason there is no crime lens. `millage-pdf.ts` reads the GA DOR millage report — read ITS header before writing any millage parser, it records three quirks that each silently cost a county. `territory.ts` answers "which utility/district covers this county, and by how much" by area-sampling one polygon against a set of others; it returns SHARES. Its `dominant` names nobody for a county that is genuinely split — which is honest and, phase219 found, the wrong question: `blend` averages across every provider weighted by coverage instead, because "who is THE provider" has no answer for a county split 41/38 while "what does this cost here" does. Prefer `blend`. `demo-artifacts.test.ts` fails the build when `public/demos/*/data.js` drifts from the code that generates it — run `pnpm demos:build` to fix, never edit the expectation. Four small modules carry the judgement-laden parts that used to live in `scripts/admin/`, where nothing tests them: `water-bill.ts` (tiered water arithmetic — bands are cumulative BOUNDS, not widths, and it refuses a volume the ladder cannot reach rather than returning a total that looks complete and is low), `county-names.ts` (Georgia has a city of Forsyth, Jackson, Douglas, Dawson and Morgan and a county of each name containing none of them — a prefix match silently priced five counties from cities up to eighty miles away), `district-millage.ts` (which county levies the published rate omits, and who pays each — the floor/ceiling range behind the tax line's disclosure), and `school-year.ts` (the vintage stamped on every school figure, which used to fall back to a string a correct parse also produces). `areas.ts` is the read side: it projects a NARROW named field per fact — `supplier`, `coversSewer` — and never passes `detail` through, because `detail` is each importer's scratchpad and an importer changing its shape once emptied the supplier note from all 29 counties. `xlsx.ts` is a dependency-free ZIP + worksheet reader, so a figure published only as a spreadsheet (EIA's tables, EIA-861) can be verified rather than taken on report; it handles no formulas, dates, styles or ZIP64 and throws when it meets them. |
| `ai/` | How the pipeline reaches a model. `gemini.ts` (phase1025) is the one way a `generateContent` request is sent — URL, key, deadline, optional 429/503 back-off — and writes each call to a ledger (`~/.config/percho/gemini-ledger.jsonl`; `pnpm --filter @percho/web gemini:spend`). `claude.ts` is the same for Claude, with a hard cap. `prices.ts` is both price tables, import-free because an admin client component reads it. Every job with words asks the Codex plan (`lib/insights/codex.ts` `runCodex`; `cities/ask.ts` for a city's long answers) and nothing else since phase1312 — `content/codex-only.test.ts` lets no other file reach a paid model. The paid models read photographs (`poi/vision-tagger.ts`, the curator), speak (the voice route, the render worker's Python) and make music (`bgm/lyria.ts`, its own endpoint); prompts and answer parsing stay beside the job they serve. `search-budget.ts` is the words that tell a searching answer how many searches it has. `words.ts` (phase1305) is the one way a small job with words is asked — a place's sentence on a page, a line said again without a removed place, a track's title — on the Codex plan, so on the Mac only. Also here: the OpenRouter video client (Seedance) and the community-tour research prompt. Every call caps `max_tokens` (CLAUDE.md §7). |
| `content/` | The one table of the content pipeline (phase1302). `parts.ts` is every part of a place's content in the order a place goes through it — who makes it (the Codex plan, the photo model, the voice model, the map, the Mac, code, a person), at which of the three levels (community, city, metro area), by which steps of `pnpm tour`, and its LAYER (page, lines, pictures, research: what a redo of it touches; CLAUDE.md §11). `versions.ts` holds the versions of every prompt and rule set that decides a part, each with when it began and what it changed; `versions.test.ts` fails when a prompt is asked in words no version has, and when a file sends a prompt no track is named for (phase1310: it reads every file that asks; every prompt has a track). `stamps.ts` writes the version a step worked with to `content_stamps` — the runner (`run-community-tour.ts`) and the step route call it as a step ends, for the tracks of the step's part or the ones `stamps` in `parts.ts` names for that step; a part made outside a step, or by a step that cannot tell what it did (a community film's lines, the scenes), stamps itself where it asks. `stamps-from-history.ts` works out the stamps of what was made before stamps were kept — a community's research read off its stored prompt, the rest by its day (`scripts/admin/backfill-content-stamps.ts` writes them). A version is a change that makes the part come out otherwise; a wording that asks the same is kept under its version (`same`) and is no number of its own, and a level's facts — how they are asked for and worded — are one track (phase1315). `codex-only.test.ts` holds every job a model does with words to the Codex plan and lists the last ones on a paid model. Read `docs/pipelines/content-pipeline.md` before changing a step. |
| `mls/` | Bridge/RESO integration: the API client with retry, and `sync-worker.ts` — written for go-live, not yet wired to anything (today's imports run through `scripts/admin/import-bridge-listings.ts`). |
| `fmls-stats/` | The FMLS market file `/admin/fmls` reads, and nothing buyer-facing. `cube.ts` is its shape and arithmetic: closed sales and active listings counted by month × city × home type × new/resale × price bin, packed as columns, summed in the browser by `sliceCube`; a median is read off the price histogram, since a median cannot be summed. `build.ts` turns feed rows into that file and holds the judgement — what one community is (`normalizeSubdivision`, the cross-county merge), what counts as new construction, which Percho community a feed name is. The feed is paged by `scripts/admin/build-fmls-stats.ts`; the file lives in the private `fmls-stats` bucket and its shape is checked on load by `lib/zod/fmls-stats.ts`. Counts and sums only — listing rows never leave the Mac that builds it. `targets.ts` is the film targets, from the same ranking — one list since phase1304: every community that sells five homes a year and is one place (a city's own name, a non-name, or a plain name scattered over a county is left out) and every city the feed files sales under, each with its share of a year's sold volume and its rank by it (`countTargets`; `mergeCount` is the table after a count — nothing deleted, what a row was first listed as kept); `scripts/admin/build-film-targets.ts` writes them to `film_targets`, whose first list is the page's Phase 1 targets tab. `coverage.ts` is what Percho's films cover of what FMLS sells — the shares of the targets on show, on a board, researched, not begun, and how many more by rank reach each next five points — and `coverage-read.ts` reads it in one call (`pnpm film:queue --coverage`). `target-queue.ts` and `research-queue.ts` are which target a batch, the research loop and the board loop take next, by that rank and as far down as each job's reach (`Reach`: an argument of its plist); `board-try.ts` is what the board loop keeps of a community it tried, and when a failure is an outage and not the community's own. |
| `zod/` | Request and payload schemas. Every API route validates through here — TypeScript types are not runtime checks (CLAUDE.md §4). |
| `auth/` | Who is asking: `requireAdmin`, and `after-sign-in.ts` — where a sign-in on the site ends (an admin in the console, everyone else on `/welcome`). |
| `geo/` | Geometry — `distance.ts` (the one haversine, miles and meters, bounding boxes, and the two radii the pipeline uses, `FIVE_MILES_M` / `SEVEN_MILES_M`), point-in-polygon. |
| `bgm/` | Background-music library: catalogue, storage paths, vibe state. |
| `cloudflare/` | Cloudflare Stream URLs and thumbnails. |
| `basic-cards/` | The card of a place with no film (phase1542). `photos.ts`, pure: which photographs stand in on it — the community's own out of its FMLS galleries, the unusual kinds first, then landmarks near by. The reads and the writes are `scripts/admin/basic-card-photos.ts` (`pnpm card:photos`). `missing-rows.ts`, pure: the communities homes are sold in that have no row, and what each is called (phase1547; `pnpm card:rows`). `page-parts.ts`, pure: the steps that make the page of a city or a metro area with no film, which of them a place owes, and what its finished page has nothing for (phase1690; `pnpm card:pages`, every six hours by `com.percho.basic-pages`). |
| `billing/` | Community Partner billing (phase341): an agent pays monthly through Stripe for one of a community's two partner seats. `stripe.ts` is Stripe over plain fetch plus webhook signature checks (no SDK); `partnership.ts` is the rules without I/O — seat count, hold times, and the one row update each Stripe event implies. Routes: `api/billing/checkout`, `api/billing/portal` (both 404 unless `BILLING_ENABLED=true`) and `api/webhooks/stripe`, the only writer of a partnership's status. Seats are held in SQL by `claim_partner_seat`, which only the service role may run. Nothing in the dashboard or the app links to any of it yet. |
| `copy/` | The public site's fixed words and choices (`site.ts`): the line, which tours the pages open on, the sources the facts are credited to. |
| `site/` | What the public site's pages read: every neighborhood and city with a tour, projected for a frame or a tile (`data.ts`) — the feed's own reads, cached ten minutes, so a tile's figures are the app's and a re-cut tour plays at once. `figures.ts` reads the counts the Agents page states, and `coverage-map.ts` draws its map: both are one row, `site_coverage`, written every night by `scripts/admin/build-site-coverage.ts` (`com.percho.site-coverage.plist`, phase1623). |
| `worker-hub/` | What the `/admin` Mac mini page reads: the lines of work (`queues.ts`), what each service is for and what may be asked of it (`services.ts`), the launchd/`ps`/log readers for the box they run on (`host.ts`), and the alert rules over all of it. The host readers answer "not the worker host" everywhere but the Mac mini, which reports itself (`report.ts`, `scripts/admin/mac-report.ts`). |
| `perf/` | Server timing helpers. |
| `cleanup/` | What the admin Cloudflare Stream cleanup reads: every uid the database still points at (`refs.ts`, paged — a short read would offer live videos for deletion) and the live/superseded/orphan classification. |
| `usage/` | What people did, for the Dashboard and `/admin/people`: `mobile_events` rows in, figures out, all pure but `people-read.ts`. `summary.ts`, `growth.ts` and `activity.ts` count everyone; `people.ts` puts the rows of one account or phone together and `person-story.ts` tells a visit in words; `agents.ts` is how far each agent has gone. |
| `review/` | `production.ts` (phase1309) is what the "To make" queue draws since it became the production table: every target at the three levels with where it stands (`fmls-stats/coverage-read.ts`, `metro_areas`), and every stamp reduced to the version each place stands on and how many places stand on each — a film on show counted by the run it was cut from. A place's line there opens its research: `research.ts` a community's, `wider-research.ts` a city's and a metro area's (phase1333). The storyboards people judge on `/review`: `boards.ts` reads and moves them, a film on show whose photos were changed back among them (the Mac does the minutes of work, `mac.ts`), `queue-view.ts` is how the queue is asked for, `photo-marks.ts` a page of photos being marked, `photo-page.ts` the owner's photo pages made by `scripts/admin/photo-review.ts`. |
| `insights/` | The move-in insight research: prompt, parser, and `codex.ts`, which shells out to the local Codex CLI. Node-only — imported from `scripts/`, never from a route. |
| `lang/` | The server's side of the app's other languages (phase1123): `lines.ts` names the free text a place's pages draw, `film.ts` lays a translated subtitle line over the English ones it stands for, `in-lang.ts` puts a page's or a film's own lines beside its English when the app asks with `?lang=` (phase1593), read from the `translations` table by `served.ts`, which also answers `GET /api/mobile/lang/<lang>`, every line at once, for apps from before it. The rows are written by `scripts/admin/translate-app.ts` — what it asks with is `translate-prompts.ts`, a file of its own since phase1310 so that the version test can read it (track `translation`) — which checks each answer before keeping it and stamps the places whose words it wrote: the render worker runs it for each film it finishes, and the scripts that write a page's text run it for the places they wrote (`translate-new.ts`, phase1219). |
| `rates/` | Freddie Mac PMMS mortgage rates for `GET /api/mobile/rates`. |
| `schools/` | School map pins for the mobile map (no attendance zones — read the header for why). |
| `docs/` | Not code: the tests that hold `DEVLOG.md` and `RELEASE.md` to their format. |
| `utils/` | Genuinely generic, domain-free helpers. If it mentions a listing or a community it does not belong here. |

### `lib/poi/` in detail

Two pipelines, each written once and parameterised by entity rather than
copied per entity.

| File | Responsibility |
|---|---|
| `entity-scope.ts` | The only thing that differs between a listing and a community — table names, join tables, revalidate paths, copy. Adding a third entity type means adding one object here. |
| `poi-actions-core.ts` | Discovery → photo fetch → review → nearby read. |
| `bucket-video-core.ts` | Approved photos → shot selection → a `generated_videos` row. |
| `{listing,community}-actions.ts` | `'use server'` adapters over the two cores. No logic. |
| `{listing,community}-video-actions.ts` | Same, for the video pipeline. |
| `tour-steps/` | The place-tour steps — research, resolve, photos, ingest, tag, filter, plan, generate (which also owns regenerate-all), assemble — one module each, plus `shared.ts` and `shots.ts`. `facts.ts` (phase1307) is the `facts` step of all three kinds of film: a place's facts asked for by themselves — after `research` for a community and a metro area, after `profile` for a city — whether the research is this run's or carried from another; its failure stops no film and is saved on the run. A city film's own steps sit beside them (phase843, phase849): `city-sites.ts` (its `ingest`), `city-commons.ts`, `city-homes.ts` (its `listings`), `city-profile.ts` (fundamentals, and each highlight's fact checked against a page), `city-script.ts` (the lines, from highlights), `city-plan.ts`, with `city-places.ts` for what they share, and `city-draft.ts` for where a script is read and written (its run's draft; the row when a cut is asked for; the run a re-telling starts on — phase1308). An AREA film — a metro area (phase1262), a row of `metro_areas` with working tables of its own since phase1303 — has two steps of its own: `area-homes.ts` (its `listings`: the homes of communities filmed in its cities) and `area-script.ts` (five chapters of its own, `AREA_FILM_SECTIONS`); its research question is `lib/cities/area-research.ts`, and every other step is the city's. Since phase318 they film a community OR a city, since phase1303 a metro area too: `scope.ts` (`TourScope`) names each kind's tables (`community_*` / `city_*` / `metro_area_*`, mirrored), `filmedAsCity` is the one question a step asks where an area follows the city's path and `cityTablesOf` hands such a step the city's tables or the area's own; every run carries its scope, and `step-route.ts` / `admin-handlers.ts` are the route bodies both `/api/admin/community-tour` and `/api/admin/city-tour` call. |
| `tour-orchestrator/` | The planning layer: Curator (describes photos), Scheduler (orders and times them), Guard (compliance), VO Pass (narration). Pure functions, well tested. |
| `google-places.ts` | The POI pipeline's Places client — nearby/text search, photo binaries. |
| `vision-tagger.ts`, `narrative.ts` | Per-photo tagging and voiceover generation. |
| `store-photo.ts` | The one way fetched bytes become a library photo (phase1025): the file under `poi/<poi>/<hash32><ext>` and its pending `poi_photos` row. A community's site, a school's, a city's, Commons and the FMLS galleries all end here; what counts as a copy and what a failure means stay with the caller. |
| `tour-orchestrator/pace.ts` | The narrator's pace as the planners count it — two figures, on purpose, with why. |
| `clip-files.ts` | A film's shots are its own (phase1311). The clip row (`photo_clips`) is one per photo and engine and stays the one place a render is asked for; its FILE is kept per render key in `photo_clip_files`. Here: `clipForShot` (the worker's lookup, in TypeScript), `driftOfCut` (what a film cut again today would play instead of its own), `prunable` (the kept files that may go — only key-named files the worker made, asked for by no cut, held by no row, two days old). `tour-steps/generate.ts` `queueShots` turns a row back to a kept file of exactly the wanted key instead of rendering again. By hand: `pnpm film:clips --slug <slug> [--remake]` (the check, and a film's own clips made again), `scripts/admin/keep-clip-files.ts` (the one-time listing of the files there were; `--prune`). `reassemble-community-tours.ts` and `trim-film-shops.ts` refuse a film whose shots would play another film's length or move. A paid Seedance clip is outside all of it: made once, played by every film. |
| `subject-box.ts` | The part of a photo its clip must keep on screen (phase600): `poi_photos.subject_box`, found by the model in the photo's tag call (`vision-tagger.ts`; a catch-up call for photos tagged before phase601) or drawn by a person in the app's photo viewer. The render worker hands it to `generate.py` (`keep_plan`); it is part of a clip's render key. A person's box is never overwritten, and saving one changes no film until the re-cut is asked for. |

---

## `apps/mobile/`

| Folder | Responsibility |
|---|---|
| `app/` | expo-router routes. `(tabs)/` is the tab bar; `listing/[id]`, `community/[slug]`, `city/[slug]` are detail screens. `place.tsx` is one place's own deck (phase404.3) — the feed screen itself over a pool the server narrowed to a city or a neighbourhood, opened from that place's Explore page. `+native-intent.tsx` turns a universal link's web path (`/c/<slug>`) into the app's route (phase335). |
| `components/` | `cards/` are the swipeable feed faces, `feed/` the deck chrome, `listing/` the detail sheets, `charts/` the small marks (ring, donut, bar, pips, columns) the place pages and the compare draw figures with. |
| `lib/feed/` | Feed generation, ordering, rhythm, behavioural signals. `place-deck.ts` is a place's own deck — a city's neighbourhoods, a neighbourhood's homes — and the link into it. `home-film-card.ts` puts a home on the community card's face, as `city-film-card.ts` does a city. `test-homes.ts` lets the six FMLS test listings stand in for a neighbourhood's homes in a development bundle only (`TEST_HOMES`). |
| `lib/listing/` | Listing detail: hotspots, tours, section nav. |
| `lib/lang/` | The buyer's language (phase1123): `device.ts` reads the phone's and the one chosen on You before the first screen, `served.ts` keeps the free text each page's answer brought in it (phase1593); a film's subtitles come with its words (`hooks/use-film-words.ts`). A line is put in the language where it is drawn, by `components/Text.tsx` — a buyer's screen imports `Text`, `TextInput` and `Alert` from there and `lib/lang/alert.ts`, never from React Native; the agent's screens import React Native's and stay English (`components/ScreenLanguage.tsx`). Everything above the drawing works in English. |
| `lib/messages/` | Messages between a buyer and an agent (phase1137): `api.ts` the routes, `thread.ts` a thread's rows (pure), `menu.ts` Report and Block, `inbox.ts` the rows of a buyer's Messages tab, one an agent, and the agents a buyer can find; `marks.ts` archived and unread as the phone keeps them (`state/inbox-marks.ts`), `lib/agent/inbox.ts` the Agent tab's one list (pure, phase1148 and 1151: `app/(tabs)/messages.tsx`; an agent's bar has `(tabs)/agent.tsx` in that place, with their clients). The sheet a buyer writes in is `app/ask.tsx`; one conversation, `components/messages/ThreadPage.tsx`, is drawn by `app/messages/[id].tsx` for the buyer and `app/agent/clients/[id].tsx` for the agent. Its name opens the person's page (phase1662): `components/messages/PersonPage.tsx`, drawn by `about/[id].tsx` beside each of the two. |
| `lib/place/` | `lines.ts` (phase958): how the Search and Saved tabs write a place — name, where, figures with the price first; a community's price is its range everywhere. Drawn by `components/PlaceTile.tsx` (grids) and `components/PlaceRow.tsx` (lists, map cards). |
| `lib/media/` | Video on the phone: how a film is fitted to its frame, and `one-player.ts` — one film plays at a time, app-wide; every player takes over before it plays. |
| `lib/gesture/` | Swipe physics and capability detection. |
| `lib/updates/` | The app takes an OTA by itself (phase1654, phase1655): `rules.ts` says when (as it starts, behind the launch mark; come back to after two minutes, on a tab, nothing going up), `seamless.ts` looks for one at each return and starts the app over, `restarted.ts` says this JS was started for an update, so the link and the notification iOS still holds are not opened again and the launch mark is not drawn twice. |
| `lib/share/` | Sharing a community or city (phase335): the link (`www.percho.co/watch/c/<slug>`, `/watch/city/<slug>` — the film alone on the web (phase336) and a universal link at once), the share sheet, and the path mapping `+native-intent.tsx` uses. |
| `state/` | Zustand stores — funnel stage, sound, preferences. |
| `theme/` | Design tokens and layout constants. Several tests here assert against component *source text*, so reformatting a card can break them. |
| `hooks/` | Cross-screen React hooks. |

---

## `scripts/`

Nothing here is imported by the apps; two pipeline steps do shell out to a
script here (`admin/dhash.py`, `admin/blank-bands.py`, and `city-page.ts` to
`city-around.ts`). Each folder is either a long-running worker or a one-shot
job.

| Folder | Responsibility |
|---|---|
| `render-worker/` | The main worker. Polls job tables on the Mac mini — film assemblies (`tour_assemblies`, `city_tour_assemblies`), per-photo clips (`photo_clips`: Ken Burns / DepthFlow / footage), outpainting and enhancement — muxes narration and BGM, uploads to Cloudflare Stream. Python + ffmpeg. The three retired queues (listing walkthrough, home tour, bucket video) left `worker.py` in phase1027; restart the workers after any merge that touches this folder. `pnpm test:py` runs its tests. `clip_files.py` (phase1311) is which file a shot plays: `photo_clips` is one row per photo and engine, shared by every film that shows the photo, so each render's file is written under its render key (`clips/<photo>-<engine>-<key>.mp4`), listed in `photo_clip_files`, and never written over; an assembly plays a paid clip first, then the kept file of the shot's own engine, move and length, then the row's present file. The web's half is `apps/web/lib/poi/clip-files.ts`; one fixture holds the two to the same answers. `spend_ledger.py` writes one line for each paid call no other record held — outpainting to `gemini-ledger.jsonl`, the talking portrait to `openrouter-ledger.jsonl`; the replicated voice goes to `tts-ledger.jsonl` with the other voices. |
| `seedance-worker/` | Owns `ai_tour_videos`: submits to OpenRouter, polls, stores the result. |
| `ken-burns/` | The Ken Burns renderer itself, callable standalone. |
| `caption-render/` | Burns captions into frames. |
| `community-tour/` | `agent-research.ts`, a local-debugging copy of the research step that `lib/poi/tour-steps/research.ts` now owns. |
| `upload-bgm/` | Mirrors the local BGM library into storage. Called by `render-worker/pull-bgm.sh`. |
| `admin/` | Operator utilities, run by hand against production: listing imports (Bridge, Redfin), area-metric importers (millage, water, electric, schools), community merges and purges, curator eval, demo assets. Allowed to use the service-role key (CLAUDE.md §3). `build-fmls-stats.ts` (daily, `com.percho.fmls-stats.plist`) builds the file `/admin/fmls` reads, and with `--targets`, as the plist has it, then runs `build-film-targets.ts`: the film targets counted from that run's cached sales, one list by what each place sells (phase1304 — no list is written by hand). `build-home-prices.ts` (weekly, `com.percho.home-prices.plist`, phase1596) keeps what homes have cost month by month in `home_prices`: Zillow's public files for ZIP codes, cities and metro areas, and a community's own line from the feed's closed sales. `research-loop.ts` (always, `com.percho.codex-research.plist`) researches those targets by rank ahead of their films, on the Codex plan's allowance and nothing paid. `board-loop.ts` (always, `com.percho.board-loop.plist`) takes the researched ones to their boards on /review, ten an hour, each tried once — one an outage stopped is held and taken again. How far down the list either goes is an argument of its plist (`--lists`, `--through-rank`): the order is the list's, the reach the owner's. `build-metro-areas.py` writes the country's metro areas from the Census Bureau's files to `data/metro-areas.json`, `seed-metro-areas.ts` (`pnpm area:seed`) puts them in `metro_areas`, and `move-areas-to-own-tables.ts` copied the two areas that were rows of `cities` (phase1303). |
| `nextdoor-seed/` | The one-shot July scrape that seeded the community layer. Its own README records that Nextdoor's terms forbid it — see `docs/references/content-provenance.md` before reusing anything here. |
| `icon-fonts/` | Rebuilds the mobile app's subset icon fonts from `brand/icons/`. |
| `osrm/` | The Mac's own drive times (phase1682): `build.sh` makes the roads of our five states ready for OSRM outside the repo, `com.percho.osrm` (in `admin/`) keeps the server up at 127.0.0.1:5055, and `lib/communities/osrm.ts` asks it first. Every minute by car on a page comes from it. |
| `maintenance/` | One-off backfills and requeues run by hand against production. `unreachable-files.py` is the exception: CI and `pnpm check` run it, and it fails when a source file is no longer imported by anything that runs. |
| `spikes/` | Experiments. Nothing in the product depends on them; treat as disposable. |

---

## `supabase/`

| Folder | Responsibility |
|---|---|
| `migrations/` | The schema, in order. **Append-only once pushed** — editing an applied migration is what broke the chain and froze `database.types.ts` as a stub for six weeks (DEVLOG 2026-08-19). Every new table ships with RLS in the same migration. |
| `functions/` | Edge functions. Currently `notify-lead`. |
| `config.toml` | Local dev stack config. |

After any migration: `pnpm db:push` then `pnpm db:types`, and commit the
regenerated `database.types.ts` in the same PR.

---

## `docs/`

| Folder | Responsibility |
|---|---|
| `design/` | UX specification. `spec-v3/` is authoritative for the mobile app; the rest are product design notes. |
| `prototypes/` | Standalone HTML/JS/Python sketches that predate a feature. Source only, not maintained; kept because `packages/shared` cites them as the origin of live decisions. |
| `pipelines/` | How the media pipelines work, end to end. |
| `devlog/` | Finished weeks of `DEVLOG.md` (`YYYY-Www.md`; whole months, `YYYY-MM.md`, through November 2026). Rotate when the week turns. |
| `marketing/` | Voice, templates, account notes, daily logs. |
| `references/` | External data sources and their terms. |
| `bgm/` | Music vibe mapping. |
| `mls-integration/` | MLS go-live readiness: what of the RESO path exists, what is still to build, owner-only steps. |
| `archive/` | Finished process artifacts — sprint prompts, verification checklists, handoffs, retired prototypes and campaigns. Not maintained. If it contradicts the code, the code wins. |

Loose file: `ios-release.md`, the App Store submission runbook.

---

## Conventions worth knowing before you edit

- **Server Components by default.** `'use client'` only for state, effects or
  browser APIs.
- **Named exports only**, except the files Next.js requires to default-export
  (`page.tsx`, `layout.tsx`, `route.ts`).
- **No barrel files.** Import the module you mean.
- **`kebab-case.ts`** filenames, `PascalCase` components, `camelCase`
  functions.
- **Colours come from the six palette tokens** in `tailwind.config.ts` —
  `bg`, `surface`, `ink`, `ink2`, `muted`, `line`. The dark-theme aliases
  (`cream`, `gold`, `bronze`) were removed in phase51; do not reintroduce a
  name that does not describe what renders.
- **Row types are projected, never hand-written** — `Row<'listings'>` from
  `lib/supabase/rows.ts`, or `Pick<Row<'listings'>, …>` when a query selects a
  subset.
- **CI is the gate.** `pnpm check` at the repo root must pass: typecheck, lint
  and tests fan out across both apps and the shared package, and the web app's
  typecheck and lint also cover `scripts/` (`apps/web/tsconfig.scripts.json`,
  `scripts/biome.json`). CI also runs the render worker's Python tests
  (`pnpm test:py` locally).
