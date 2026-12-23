# Brief — redesign Percho's "Compare" screen

You are the designer. Design the screen and build it as one working HTML
prototype. Read this whole brief, look at every image in `context/`, read
`context/v3-index.html` and `data.js`, then design.

## 1. The product

Percho is an iOS app for US homebuyers: "feel the neighbourhood before you
move". Its unit is the **community** (a subdivision / neighbourhood), shown as
a short film plus an "Explore" page of facts. Buyers save communities, then
want to choose between them. Real-estate agents use the same app to guide
their clients.

**Compare** puts 2–5 saved communities side by side. A buyer opens it when
they are stuck between a shortlist ("Windward or Three Bridges?"). An agent
will send one to a client. It has to answer, in seconds, on a phone:
*how do these differ, and what do I give up by choosing each?*

Today almost nobody opens it (7 opens in three weeks). The owner wants it to
be genuinely valuable to buyers and agents — and it must look as good as the
rest of the app.

## 2. What the app looks like today (authoritative — match it)

Real captures of the shipped app, in `context/`:

- `app-01-feed-card.jpg` — the feed: a film card, with four figures under the
  place's name (median price · year built · HOA fee · schools).
- `app-02-place-page.jpg`, `app-03-place-page-lower.jpg` — a community's
  page: photo, deep-green name band, then tiles. **A tile is: a bold label,
  one large figure, one grey line.** This is the app's core visual grammar.
- `app-07-search.jpg` — the finder (pills, photo tiles).
- `app-09-compare-today.jpg` — the Compare that ships today (three colours,
  rings). The owner finds it weak.
- `app-theme-tokens.ts`, `app-theme-typography.ts` — the real colours, radii
  and type scale. White background, near-black ink (#111), grey (#5E5E5E),
  hairlines (#E2E2E2), and ONE accent: deep green #0E4534. System font (SF).

Owner's standing taste (he judges a screen in seconds, on his phone):
- White + deep green. He has rejected gradients, dark cards, and decoration.
- "Each thing is said once." A value identical for every place is said once,
  not once per place. Never two encodings of the same figure on one screen.
- Plain words a buyer new to the city would use. No jargon, no icons standing
  in for words.
- He rejects long pages: "太长了 没人会看这么多" (too long, nobody reads this).
- Earlier, of the first Compare: "比较页面要生动一些" (make it livelier) and
  "比较的结果都是线 太单一" (everything is a line — too uniform). So he wants
  life and variety of form — but see below, also unity.

## 3. The history of this redesign (what he has already said)

- v1: one long page of cards. → "太长了 做成多个tab: In short, Community,
  Home, Convenience, Schools, Cost, Safety" (too long — make it tabs, these
  seven, in this order).
- He also asked that the per-place pros and cons be merged into the first
  tab, the cons simply called **"Trade-off"**, placed second (after what
  stands out).
- v2 (tabs, text lines, bars/rings/stacks in three colours). →
  **"UI不好看 重新设计这个板块 风格统一 重点突出 有内容"** — the UI is not
  good-looking; redesign it; **unified style, clear emphasis, real content**.
- v3 (what you see in `context/v3-tab-*.png`, source `context/v3-index.html`):
  everything became rows of big figures in three columns, a pale-green
  one-sentence lead per tab, green on the figure worth having, a card per
  place in "In short". → **"有进步但是不够好"** — better, but not good enough.

So v3 is the baseline to beat. Look hard at it and decide for yourself what
is still not good enough — as a senior product designer would. (My own
guesses, which you may overrule: it is correct but flat and table-like; every
tab looks the same, so nothing is memorable; the "In short" tab is three long
lists; the photographs — the app's best asset — are small; there is little
sense of a *verdict* or of the places' character.)

## 4. What the screen must contain

Seven tabs, in this order: **In short · Community · Homes · Convenience ·
Schools · Cost · Safety**. ("Homes" may be renamed "Home" if you prefer.)

- **In short** — the answer. Per place: what stands out, then "Trade-off"
  (what you give up). It may also carry a one-sentence overall read. When the
  buyer has told the app their budget and where they work, it should speak to
  that first.
- **Community** — what is inside: photographs of the same kind of place side
  by side (entrance / pool / streets), shared amenities, HOA fee.
- **Homes** — what sells there: price (median and the 10th–90th range), home
  type, year built, size, lot, bedrooms, common features.
- **Convenience** — rush-hour drive to a place of work (Downtown / Buckhead /
  Perimeter / the airport; the buyer's own when known), nearest groceries,
  park, hardware store.
- **Schools** — elementary / middle / high: each school's standing in Georgia
  as "Top N%", its name and distance; the school district.
- **Cost** — a month to hold the typical home before the mortgage: property
  tax + HOA fee + utilities.
- **Safety** — nearest hospital, FEMA flood zone. (Nothing else: see rules.)

All figures are real and are in `data.js` (`window.COMPARE_DEMO.places`, five
communities). `context/v3-index.html` already contains working JavaScript
that derives everything from that data — the rules for which place "stands
out" on each fact (`axesOf`, `ends`, the gap thresholds), the monthly cost
(`monthOf`), the budget fit (`fit`), the per-tab sentences, and the
researched lines (`ownOf`, `ownLines`: `own` → `merged` → `codex`, each
`{good:[{line,why,source}], watch:[…]}`). **Reuse that logic freely; your job
is the design.** Do not invent a figure, a rating or a fact that is not in
the data.

## 5. Hard rules

- 2 to 5 places. The prototype must let me switch between 2, 3 and 5 places
  (use the five in the data: windward, three-bridges, hillbrooke, avensong,
  harlow-east; default three: windward, three-bridges, hillbrooke) and must
  look right at each count on a 390–402 pt wide phone.
- A switch for the buyer's state: nothing known / budget $650K–$850K and
  works at Perimeter (as v3 has).
- No overall score and no single "winner". Naming the place that leads on
  one fact (lowest price, shortest drive) is fine.
- Fair housing: nothing about who lives there (age, families, income,
  ethnicity, religion), no crime, no "safe". Schools are "nearby, not an
  assignment".
- English UI text. Plain words.
- It will be built in React Native with plain views — no chart or SVG
  library. The app already has these marks: a ring, a donut, a bar, pips,
  columns, a simple line. Anything you draw must be buildable from
  rectangles, rounded rectangles, circles and images. No web-only tricks the
  phone cannot do (no hover; scrolling and taps only).
- No external files: no CDN, no web fonts, no libraries. System font stack.
  Images only from the URLs in the data.

## 6. Deliverables (write them in this folder)

1. `index.html` — the prototype. One file. It loads the data with
   `<script src="data.js"></script>` (keep exactly that relative path). A
   neutral page with: the two switches (places 2 / 3 / 5; buyer state) and
   ONE phone frame, max-width 402px, containing the full working screen: all
   seven tabs working, the drive-destination choice working. It must also
   honour `?tab=<short|community|homes|convenience|schools|cost|safety>`,
   `?buyer=1` and `?n=2|3|5` in the URL so that each state can be opened
   directly (I will screenshot those).
   The phone's content should be a real design at real size — it is what the
   owner will judge, on his own phone, in seconds.
2. `NOTES.md` — short and plain: what you judged wrong with v3, the design
   idea, what you did on each tab, and anything you are unsure of. No design
   jargon.

You cannot run a browser here. Write carefully; I will render it and send
you screenshots for a second pass.
