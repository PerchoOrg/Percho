/**
 * `script` for an AREA film (phase1262): the lines and the photographs under
 * them, written from the area's research and the photos its places hold.
 *
 * An area — "Greater Atlanta" — is told to someone moving there, in five
 * chapters of its own (`AREA_FILM_SECTIONS`; owner 2026-12-24: 「这五章可以作为
 * 影片」). Everything after this step is a city film's: the script is kept
 * on its run as a city's is (phase1308, `lib/cities/film-draft.ts`) and goes
 * onto the area's row (`metro_areas.profile.film`, its own table since
 * phase1303) when a cut is asked for; `plan`, the clips and the cut read it
 * as they read a city's — the tour's own orchestration, never a second one.
 *
 * What is this film's own, and the owner's:
 *   · a picture every three or four seconds — his word on the sample drawn
 *     with a sentence a picture: 「字幕怎么那么多？是不是照片太少？」;
 *   · no more than three pictures of one place (2026-12-24, of every film);
 *   · what a place costs you is not said — 「不用在片子里刻意说缺点 我们有facts
 *     部分」 — and neither is who lives there or whether it is safe;
 *   · schools are told (2026-12-28: 「学校肯定是要讲的」), in two lines of
 *     "where": how they are run, then the two or three districts whose figure
 *     of the state's own measure is highest, beside the state's — never a
 *     publisher's rank, never a district under the state's figure;
 *   · work is the commute chapter's first line (「就业有写到吗？」) and the
 *     weather has two of Life's three (「留在life里」, weighing more): fourteen
 *     lines since phase1407, twelve before;
 *   · the area's own Facts are among what it is written from (2026-12-28:
 *     「现在结合research 和facts 给我出编排和旁白」): what its page prints under
 *     Good to know and Trade-off, each already held against its source, is put
 *     to the writer by chapter (`areaPageFacts`). A trade-off is said only
 *     where a chapter's own question is about it — the page has the rest.
 *   · of a landmark, the whole of it from outside before a view from inside
 *     it through glass — a leaning said to the writer, not a rule (2026-12-28,
 *     having sent back two views out of the Space Needle's deck: 「对于大都会区的
 *     标志性建筑来讲我觉得overview 会更好 隔着玻璃有反光之类的 不好 不要加死规则
 *     可以加一点暗示」).
 *
 * One draft, as a city's script (a second only when the call itself fails);
 * what the rules find is kept as notes, never a refusal. The writer is the
 * Codex plan's, as research and a community's narration are.
 */
import {
  type AreaChapter,
  type AreaPlace,
  type AreaResearch,
  parseAreaResearch,
  schoolFacts,
} from '@/lib/cities/area-research';
import { jsonIn } from '@/lib/cities/ask';
import { AREA_FILM_CHAPTERS, AREA_FILM_SECTIONS, sectionOrder } from '@/lib/cities/chapters';
import { type FilmPhoto, buildCityFilm } from '@/lib/cities/film';
import {
  type PoolPhoto,
  type SceneMap,
  describesPeople,
  readCityPhotoPool,
} from '@/lib/cities/photo-pool';
import { type AnyFactRow, newestAnswer, readFactsOf } from '@/lib/communities/facts-store';
import type { AreaFactTopic } from '@/lib/communities/wider-facts';
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';
import { showsAChain } from '@/lib/poi/chains';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import type { AreaHome, AreaLentPlace } from './area-homes';
import {
  type DraftLine,
  STRONG,
  isWideView,
  offeredPhotos,
  showsHomes,
  storedLine,
  strongOf,
  twoAPlace,
  unhurried,
  unknownFigures,
} from './city-script';
import { cityTablesOf } from './scope';
import { type RunRow, type TourDb, saveStep } from './shared';
import { CROWD_WORDS } from './shots';

/** Photos of one place the writer is offered. */
const PHOTOS_PER_PLACE = 4;
/** The fewest offered photos a film can be written from: thirty pictures and a choice. */
const MIN_POOL = 30;
/** The most pictures of one place in a film (owner 2026-12-24: 「同一个地方不要超过三张」). */
export const PLACE_PICTURES = 3;
/** A film runs to here and no further — under two minutes: a line of its longest chapter is left out past it. */
const MAX_FILM_S = 120;
const ATTEMPTS = 2;
/**
 * What a film says in numbers at most. Owner 2026-12-29, of 26: 「太多数字了 像是罗列facts的感觉」;
 * of ten and under, told as a list of places: 「不是很好」; of two: 「旁白矫枉过正 facts和数字过于少了」.
 */
const MAX_FIGURES = 14;

/** A fact of the area's page as the writer is given it, under the chapter its group belongs to. */
export interface AreaPageFact {
  chapter: AreaChapter;
  side: 'good' | 'watch';
  line: string;
  why: string;
  /** The site of the page that says it: what a card names as its source. */
  source: string;
}

/** The film's chapter each group of the page's Facts is told in. */
const CHAPTER_OF_TOPIC: Record<AreaFactTopic, AreaChapter> = {
  sides: 'where',
  schools: 'where',
  homes: 'budget',
  work: 'commute',
  'getting-about': 'commute',
  costs: 'costs',
  weather: 'living',
  life: 'living',
};

/**
 * What the area's page prints of its newest answer, by the film's chapters:
 * the facts in plain words that are in a group, not left off the page and not
 * marked by a reviewer. PURE.
 */
export function areaPageFacts(rows: readonly AnyFactRow[]): AreaPageFact[] {
  return newestAnswer(rows)
    .filter((r) => r.topic && r.left_out === null && !r.dropped_at && r.plain_line && r.plain_why)
    .sort((a, b) => (a.side === b.side ? a.place - b.place : a.side === 'good' ? -1 : 1))
    .map((r) => ({
      chapter: CHAPTER_OF_TOPIC[r.topic as AreaFactTopic],
      side: (r.plain_side ?? r.side) as 'good' | 'watch',
      line: r.plain_line as string,
      why: r.plain_why as string,
      source: r.source.replace(/^https?:\/\/(?:www\.)?/, '').split('/')[0] ?? '',
    }));
}

/** A page's fact as a fact a line's figures are held to. */
const asFact = (f: AreaPageFact) => ({
  chapter: f.chapter,
  fact: `${f.line}. ${f.why}`,
  source: f.source,
});

export interface AreaScriptPlace {
  name: string;
  city: string;
  chapter: AreaChapter;
  shows: string;
  photos: PoolPhoto[];
}

/**
 * The places a script may show: each researched place the map found, with the
 * photos of it that can be used — best first, one of a scene. PURE.
 */
/**
 * A photograph that shows where people live, from outside (phase1267): houses,
 * or the towers and rows a city's homes mostly are — Greater Seattle's Budget
 * places are condominiums and townhomes — and not the lounge, lobby, gym or
 * pool a development's own photographs are half made of. PURE.
 */
export function showsDwellings(description: string): boolean {
  if (
    /\b(lounge|lobby|interior|kitchen|bedroom|living room|fitness|gym|pool|clubhouse)\b/i.test(
      description,
    )
  ) {
    return false;
  }
  return (
    showsHomes(description) ||
    /\b(apartments?|condominiums?|condos?|high-rise|tower|townhouse)\b/i.test(description)
  );
}

/**
 * A place's offered photographs with its best wide view among them (phase1413).
 * One photograph of a scene is offered, the one the grouping of scenes lists
 * first — and that grouping reads descriptions, not pictures: of the Jackson
 * Street Bridge's skyline it listed a night view of parked cars (0.90) before
 * the sunset the tagger marked 0.95, so the sight a film should open on had no
 * good picture to open with. The highest-marked wide view of a place takes its
 * scene's place among the offered. PURE.
 */
function withBestView(strong: readonly PoolPhoto[], offered: readonly PoolPhoto[]): PoolPhoto[] {
  const view = sharpFirst(
    strong.filter((p) => isWideView(p.description)).sort((a, b) => b.score - a.score),
  )[0];
  if (!view || offered.some((p) => p.id === view.id)) return [...offered];
  const scene = (p: PoolPhoto) => p.scene ?? p.id;
  return [view, ...offered.filter((p) => scene(p) !== scene(view))].slice(0, PHOTOS_PER_PLACE);
}

/**
 * How many of a photograph's own pixels cross the frame once it is cut upright
 * (9:16) to fill a phone. The owner, of a film whose every photograph the
 * tagger had marked 0.90 or over: 「整体感觉照片质量还是不够好 尤其是头几个」
 * (2026-12-29) — it opened on a 1616×1080 skyline, 608 of its pixels across a
 * 1080 frame, and its homes were 1024×768 galleries, 432 across.
 */
export const uprightWidth = (p: Pick<PoolPhoto, 'width' | 'height'>): number | null =>
  p.width && p.height ? Math.round(Math.min(p.width, (p.height * 9) / 16)) : null;
/** Blown up to more than half again its size: it reads as blurred. */
export const isSoft = (p: Pick<PoolPhoto, 'width' | 'height'>) =>
  (uprightWidth(p) ?? SOFT_UNDER) < SOFT_UNDER;
const SOFT_UNDER = 700;
/** The sharp before the soft, each group in the order it came. PURE. */
const sharpFirst = <P extends Pick<PoolPhoto, 'width' | 'height'>>(photos: readonly P[]): P[] => [
  ...photos.filter((p) => !isSoft(p)),
  ...photos.filter(isSoft),
];
/** Taken in daylight, by what its description says. */
const byDay = (p: PoolPhoto) =>
  !/\b(night|dusk|sunset|sunrise|evening|twilight|illuminated|lit up|fireworks)\b/i.test(
    p.description,
  );

/**
 * A picture taken too near for an area's film (phase1441): a room, or a few
 * people at a stall, a counter, a classroom's desks, a playground. Owner
 * 2026-12-29: 「都会区和community不一样 最好不要有那种市场里几个人那种过于生活化的
 * 照片」 — and the writer, told so, still put a produce stall and a market's
 * aisle under the sales tax. So it is not offered. PURE.
 */
export const tooNear = (description: string) =>
  /\b(interior|indoors?|inside|stalls?|counters?|deli|aisles?|classroom|class in session|playground|splash pad|food hall|dining room|tables?)\b/i.test(
    description,
  );

/**
 * A photograph with people in it, by what the tagger wrote of it (phase1445).
 * Owner 2026-12-29: 「大都会的照片里不要有人」 — stricter than a city's film,
 * which keeps a street with passers-by and a place in use: an area's film
 * shows places, and none of its pictures has anyone in it. PURE.
 */
export const hasPeople = (description: string) =>
  describesPeople(description) ||
  CROWD_WORDS.test(description) ||
  /\b(pedestrian|patrons?|shopper|walkers?|riders?|commuters?|travell?ers?|passengers?|tourists?|hikers?|joggers?|residents|workers|staff|someone|bustling|busy|football game|ball ?game|class in session|band|team)\b/i.test(
    description,
  );

/** A photograph the film may show: not a chain's front under another place's name (`showsAChain`), nor one taken too near, nor one with people in it. */
const mayShow = (p: PoolPhoto) =>
  p.usable &&
  !showsAChain(p.description, p.place) &&
  !tooNear(p.description) &&
  !hasPeople(p.description);

export function areaScriptPlaces(
  places: readonly AreaPlace[],
  pool: readonly PoolPhoto[],
  /** Filmed communities lent for the Budget chapter (`area-homes.ts`): only their photos of homes. */
  homes: readonly AreaHome[] = [],
  /** Places of the cities' own films (`area-homes.ts`): the photographs those films show first. */
  lent: readonly AreaLentPlace[] = [],
): AreaScriptPlace[] {
  const found = places.flatMap((place): AreaScriptPlace[] => {
    if (!place.place_id) return [];
    const own = pool.filter(
      (p) =>
        mayShow(p) &&
        p.placeId === place.place_id &&
        // A Budget line is spoken over homes, whatever else a development's photos hold.
        (place.chapter !== 'budget' || showsDwellings(p.description)),
    );
    // A place with sharp pictures offers those: of twice as many, the sharp first.
    const photos = withBestView(
      strongOf(own),
      sharpFirst(offeredPhotos(strongOf(own), PHOTOS_PER_PLACE * 2)).slice(0, PHOTOS_PER_PLACE),
    );
    return photos.length
      ? [{ name: place.name, city: place.city, chapter: place.chapter, shows: place.shows, photos }]
      : [];
  });
  const fromFilms = lent.flatMap((place): AreaScriptPlace[] => {
    const own = pool.filter((p) => mayShow(p) && p.poiId === place.poi_id);
    const shown = place.photos.flatMap((id) => own.find((p) => p.id === id) ?? []);
    const others = offeredPhotos(
      strongOf(own.filter((p) => !place.photos.includes(p.id))),
      PHOTOS_PER_PLACE,
    );
    const photos = [...shown, ...others]
      .filter((p) => place.chapter !== 'budget' || showsDwellings(p.description))
      .slice(0, PHOTOS_PER_PLACE);
    return photos.length
      ? [
          {
            name: place.name,
            city: place.city,
            chapter: place.chapter,
            shows:
              place.chapter === 'budget'
                ? `HOMES — a community in ${place.city}: what homes there look like.`
                : `In ${place.city} — a place its own film shows.`,
            photos,
          },
        ]
      : [];
  });
  const communities = homes.flatMap((home): AreaScriptPlace[] => {
    const own = pool.filter(
      (p) =>
        p.usable &&
        !hasPeople(p.description) &&
        p.poiId === home.poi_id &&
        showsHomes(p.description),
    );
    const photos = sharpFirst(offeredPhotos(strongOf(own), PLACE_PICTURES * 2)).slice(
      0,
      PLACE_PICTURES,
    );
    return photos.length
      ? [
          {
            name: home.name,
            city: home.city,
            chapter: 'budget',
            shows: `HOMES — a community in ${home.city}: what homes there look like.`,
            photos,
          },
        ]
      : [];
  });
  // One place once: as research named it, else as a city's film shows it.
  const seen = new Set<string>();
  return [...found, ...fromFilms, ...communities].filter((place) => {
    const poi = place.photos[0]?.poiId ?? '';
    if (seen.has(poi)) return false;
    seen.add(poi);
    return true;
  });
}

/**
 * Each card on a picture of its line, IN THE ORDER the line says them
 * (phase1271). A city film's timing (`timeCallouts`) puts each card on the
 * free picture nearest its words, and a line that says three prices near its
 * end printed the last one first: "$700K · Alpharetta" over the words
 * "Marietta's typical home costs around $460,000". Here the cards are ranked
 * by where their words fall and take the pictures in that order, each as near
 * its words as the order allows; a card whose words the line does not say, or
 * one more than the line has pictures, is left out. PURE.
 */
export function cardsInOrder(lines: readonly DraftLine[]): DraftLine[] {
  return lines.map((line) => {
    const say = (line.say ?? '').toLowerCase();
    const shots = (line.shots ?? []).map(({ callout: _c, ...shot }) => ({
      ...shot,
    })) as NonNullable<DraftLine['shots']>;
    const cards = (line.shots ?? [])
      .flatMap((shot) => (shot.callout ? [shot.callout] : []))
      // A card is a figure: one that names a part of the area is not drawn (phase1424).
      .filter((card) => /\d/.test(String(card.big ?? '')))
      .flatMap((card) => {
        const said = typeof card.said === 'string' ? card.said.toLowerCase().trim() : '';
        const at = said ? say.indexOf(said) : -1;
        return at < 0 ? [] : [{ card, mid: (at + said.length / 2) / Math.max(1, say.length) }];
      })
      .sort((a, b) => a.mid - b.mid)
      .slice(0, shots.length);
    let next = 0;
    cards.forEach(({ card, mid }, i) => {
      // As near its words as the order allows, leaving a picture for each card after it.
      const want = Math.min(shots.length - 1, Math.floor(mid * shots.length));
      const at = Math.min(Math.max(want, next), shots.length - (cards.length - i));
      const { said: _said, ...shown } = card;
      const shot = shots[at];
      if (shot) shot.callout = shown;
      next = at + 1;
    });
    return { ...line, shots };
  });
}

/** The photographs a film may open on, best first: the wide views of the places that show the area. */
const OPENINGS = 4;

/** Research names the views of the area itself first among its "where" places: this many. */
const AREA_VIEW_PLACES = 4;

/**
 * The film's opening candidates: the wide views of ONE sight — the first of
 * the "where" places research named for the area itself that has any, the
 * tagger's best first. PURE.
 *
 * Research names those sights in the order people know the area by, and that
 * order is the choice (phase1413). Until now the wide views of the first four
 * were pooled and sorted by the tagger's mark alone, and Greater Atlanta
 * opened on a lake in Piedmont Park with Midtown behind it (1.00) over the
 * skyline from the Jackson Street Bridge (0.95), the sight named first. Owner
 * 2026-12-28: 「感觉第一个开头的照片不够好 不够有这个大都会区的代表性」.
 */
export function areaOpenings(places: readonly AreaScriptPlace[]): PoolPhoto[] {
  const views = places
    .filter((p) => p.chapter === 'where')
    .slice(0, AREA_VIEW_PLACES)
    .map((p) =>
      p.photos.filter((ph) => isWideView(ph.description)).sort((a, b) => b.score - a.score),
    );
  // The film's face is sharp and taken by day (phase1438): the first sight that has such a
  // view opens the film, and only where none has does the first sight's best, as before.
  const clear = views.map((v) => v.filter((p) => !isSoft(p) && byDay(p)));
  // The film's first line is said of the area's skyline: a sight with a clear view of one comes first.
  const skyline = clear.map((v) => v.filter((p) => /\bskyline\b/i.test(p.description)));
  return (
    skyline.find((v) => v.length > 0) ??
    clear.find((v) => v.length > 0) ??
    views.find((v) => v.length > 0) ??
    []
  ).slice(0, OPENINGS);
}

/**
 * The opening put right on lines already written (`--keep-lines`): the first
 * picture gives way to the best opening view, which takes its place and its
 * card; a line that showed that view elsewhere shows it no more, and nothing
 * else moves. Lines that open on a view already are returned as they are. PURE.
 */
export function reopened(lines: readonly DraftLine[], openings: readonly PoolPhoto[]): DraftLine[] {
  const first = lines[0];
  const ids = openings.map((p) => short(p.id));
  const was = first?.shots?.[0];
  if (!was || ids.length === 0 || ids.includes(was.photo ?? '')) return [...lines];
  const best = ids[0] as string;
  return lines
    .map((line, i) => ({
      ...line,
      shots:
        i === 0
          ? [
              { ...was, photo: best },
              ...(line.shots ?? []).slice(1).filter((s) => s.photo !== best),
            ]
          : (line.shots ?? []).filter((s) => s.photo !== best),
    }))
    .filter((line) => line.shots.length > 0);
}

/**
 * The film opens on one of its opening candidates (phase1267 — owner, of
 * Greater Seattle's first board: 「前几个照片不好看」; its first picture was a
 * viewpoint's wall with visitors sitting on it). When the writer's first
 * picture is not one of them, the best is put in front — taken from wherever
 * else the draft used it. PURE.
 */
export function openOnAView(
  lines: readonly DraftLine[],
  openings: readonly PoolPhoto[],
): DraftLine[] {
  const first = lines[0];
  const ids = openings.map((p) => short(p.id));
  if (!first || ids.length === 0 || ids.includes(first.shots?.[0]?.photo ?? '')) return [...lines];
  const best = ids[0] as string;
  const without = lines.map((line) => ({
    ...line,
    shots: (line.shots ?? []).filter((s) => s.photo !== best),
  }));
  const head = without[0] as DraftLine;
  return [
    { ...head, shots: [{ photo: best }, ...(head.shots ?? [])].slice(0, 4) },
    ...without.slice(1),
  ].filter((line) => (line.shots ?? []).length > 0);
}

const short = (id: string) => id.slice(0, 8);

export function areaScriptPrompt(input: {
  area: string;
  state: string;
  research: AreaResearch;
  places: readonly AreaScriptPlace[];
  /** The Facts of the area's page (`areaPageFacts`): none for an area not asked yet. */
  page?: readonly AreaPageFact[];
}): string {
  const { area, research, places } = input;
  const page = input.page ?? [];
  const onPage = page.length
    ? `

WHAT THE AREA'S PAGE SAYS — its Facts, by chapter
These are printed on the area's page under Good to know (+) and Trade-off (−), each already read against its source. The film is written from both: FACTS gives each chapter its figures, and these say what living here is like beyond them. In at least four of the five chapters, one line carries something of these that FACTS does not have, in the place the chapter's telling gives it. A figure in one may be said, with its card, as a figure of FACTS may. The film is not a list of drawbacks — the page has them: a − is said only where a chapter's own question is about it (the summer's heat, the drive to work, a tax), plainly and once.
${AREA_FILM_CHAPTERS.map(
  (c) =>
    `${c}:\n${page
      .filter((f) => f.chapter === c)
      .map((f) => `  ${f.side === 'good' ? '+' : '−'} ${f.line} — ${f.why} (${f.source})`)
      .join('\n')}`,
).join('\n')}`
    : '';
  const sections = AREA_FILM_SECTIONS.map((s) => `${s.chapters[0]} ("${s.label}")`).join(', ');
  // The schools' figures are facts of "where": how they are run, the state's, then each district's, highest first.
  const told = [...research.facts, ...schoolFacts(research.schools)];
  const facts = AREA_FILM_CHAPTERS.map(
    (c) =>
      `${c}:\n${told
        .filter((f) => f.chapter === c)
        .map((f) => `  - ${f.fact}${f.figure ? ` [card: ${f.figure}]` : ''} (${f.source})`)
        .join('\n')}`,
  ).join('\n');
  // What a research since phase1407 says of each part beside its sentence: prices, jobs, rail, miles.
  const weighed = (p: AreaResearch['parts'][number]) =>
    [
      p.homes ? `homes ${p.homes}` : '',
      p.jobs?.length ? `jobs at ${p.jobs.slice(0, 4).join('; ')}` : '',
      p.rail ? `rail: ${p.rail}` : '',
      p.miles ? `${p.miles} miles from the core` : '',
    ]
      .filter(Boolean)
      .map((s) => `\n      ${s}`)
      .join('');
  const parts = research.parts
    .map((p) => `  - ${p.name}: ${p.cities.join(', ')} — ${p.known_for}${weighed(p)}`)
    .join('\n');
  const offered = places
    .map(
      (p) =>
        `${p.name} — ${p.city} [researched for: ${p.chapter}] ${p.shows}\n${p.photos
          .map(
            (ph) =>
              `    ${short(ph.id)} [${ph.score.toFixed(2)}]${isWideView(ph.description) ? ' (wide view)' : ''}${isSoft(ph) ? ' (SOFT)' : ''}: ${ph.description}`,
          )
          .join('\n')}`,
    )
    .join('\n');
  return `Write the narration of a short film about ${area} for someone who is moving there from another part of the country and has not chosen where in it to live. It is spoken by one calm voice over photographs: someone who has lived there a long time EXPLAINING HOW THE PLACE FITS TOGETHER to a newcomer. After it they should know how the area divides, roughly which part fits their budget and their drive to work, what living here costs and what a year here is like.

THE FILM
- Five chapters, in this order, each told together: ${sections}.
- Fourteen lines: five for "where" — it is the question they came with — three for "living", and two for each of the other chapters.
- Unhurried. The film runs about 1 minute 50 seconds and is 175 to 190 words in all, counted the ordinary way: the voice leaves room for the pictures. A line is ONE thought in one or two short spoken sentences, 11 to 15 words.
- EXPLAIN, DO NOT REPORT. Every line tells the newcomer something they could not have seen in the photograph and would not have guessed from outside: what locals call a thing and what it means, how two places stand to each other, why a fact changes where one would look for a home. A line never describes its picture ("Marietta keeps its old depot"), never reads out a report ("trade, transportation and utilities lead employment"), and never strings places together ("from East Point through Stone Mountain to Lawrenceville"): a line names two places at most.
- AND EVERY LINE STANDS ON A FACT from FACTS or THE PARTS — a figure, a name, how a thing is run, what reaches where. No line is only a mood, a question to the viewer or advice. The film says TEN TO FOURTEEN figures in all, counting each number said, and every chapter says at least one. A line says one figure, or two that are heard as one thing — a pair set against each other (the area and its core city; two tax rates), the two ends of a range ("from about $230,000 to $740,000"). Never three, and never a run of places each with its own number: the area's page has the list.
- Each chapter's first sentence makes sense to someone who jumped straight to that chapter.

WHAT EACH CHAPTER TELLS
The viewer asked these questions. Answer each from FACTS, one thing at a time: a line that hurries through three facts is heard as none.
- where: line one, the thing an outsider gets wrong first, said over the film's opening view the way a local would say it to a visitor, and with no figure in it: "When someone says they live in Atlanta, they might live nowhere near this skyline." Lines two and three, how the area divides — line two begins with the two figures that prove line one (how many people live in the area, how few of them in the core city), then how the area divides, as locals say it (a ring road and its name, a lake, a river, a county line — from THE PARTS): what lies on each side, the city or two that stand for a side, and what sets living there apart — from THE PARTS (a downtown of its own, rail, how far from the core, what homes run to), never from what the photograph already shows. The parts a newcomer hears of first get the room. Never a list of highways. Lines four and five, the public schools, where FACTS has them: line four, how they are run — how many districts, by county or by city, which cities run their own. Line five, the two or three districts whose figure is the highest, each named with the part of the area it serves, and ONE figure for them all — the highest of them, or how far they stand over the state's — never a figure a district: never "best", "top" or "strong", and never a district whose figure is under the state's. If FACTS has no schools, two more lines on the parts.
- budget: line one, how far the typical home's price spreads across the area — its low end and its high end, and where each lies. Line two, the middle: the one figure most of the area sits near, the cities there, and what kind of home that is (from their photographs: a street of houses, townhomes, towers of condos).
- commute: line one, where the work is — the job centres by name and what is at each (an airport, a hospital district, office towers), with one figure: how many jobs the area holds, or how many its largest employer has. Line two, getting to it — where the job centres are, what rail reaches and what it does not, with one figure: the average trip, or the share who drive alone.
- costs: the income tax and the sales tax in one line; in the other, what a typical owner pays in property tax a year — the range across its counties, naming the lowest and the highest.
- living: lines one and two, the year's weather. One for the summer and the winter, with one figure — how many days reach 90°F — and the rest in words: the nights, the snow, the rain. One for what the averages do not say, from FACTS, with its figure where FACTS has one: the damp, the pollen, the smoke, the cloudy days, how early it is dark in December, the storms. Line three, where weekends go, naming three places.

HOW IT IS SAID
- For the ear. A long number is said short — "6.5 million people", "530,000", never "6,482,182". Money is rounded as people say it — "about $270,000", "around $460,000", never "$268,494" — and a card prints it the same way ("$270K"). A rate, a count of minutes or of days is said as the fact has it, as digits ("4.99 percent", "32 minutes").
- The sentence does not name its source ("Zillow put…", "the Census counted…"): the card carries the source. No "estimated", no "approximately", no year unless the fact is about a date.
- Say only figures that are in FACTS, and build no line on a figure whose source is an agent's or a broker's own page: a government, a transit agency or a data publisher's.
- The voice of someone explaining their own place: "locals call it…", "…have downtowns of their own", "…which is why…" — but never "we", "our" or "I": "locals", "people here". Plain statements a local would nod at. No selling ("vibrant", "booming", "best", "perfect"), no advice ("you should"), no warnings and no complaints: say what is so and let the figure speak. A fact that sounds like a drawback (a long drive, a hot summer, a high tax) is said as plainly as any other, never dwelt on.
- Never say who lives in a place (no race, ethnicity, nationality, religion, age, income class, "families") and nothing about crime or safety.
- Name the cities. The area's own name is said in the first line and seldom after.

THE PHOTOGRAPHS
- Every line is spoken over TWO or THREE photographs — three only under a line of 14 words or more: a picture stays three to four seconds, long enough to be looked at.
- AN AREA IS SEEN FROM FURTHER BACK THAN A NEIGHBOURHOOD. Take the photograph that shows the scale of a place: a skyline, a view from the air, a whole street or square, a waterfront, a stadium, a station with its train, a campus, a row of homes down a street. Of two that fit, the one marked (wide view). NOT a close picture of a few people — at a market stall, at a table, in a classroom, on a playground — and not a room where the place has a picture from outside: that is a neighbourhood's picture, not an area's. NO PEOPLE: an area's film shows places, and none of the photographs offered has anyone in it — do not write a line that needs one. A courthouse or a city hall only when nothing else shows that city.
- Vary them: never two alike in a row — two views from the air, two squares, two buildings' fronts — and not the same kind of picture line after line.
- Of a landmark everyone knows the area by, a view that takes in the whole of it — from outside, from across the water, from the air — tells more than a view from inside it, and a picture taken through glass tends to carry its reflections: where a place has both, lean to the first.
- A photograph is of a place the line names, or of a place in a city the line names, or shows the very thing the line says (a train under a line about rail). Give them in the order the line says them.
- A line about what homes cost is spoken over photographs of HOMES, in the cities it names where PLACES has them (the places marked HOMES) — never over a park, a city hall or a market.
- Use the ids from PLACES. Never the same photograph twice in the film; no more than two photographs of one place under a line, nor ${PLACE_PICTURES} of it in the whole film.
- The film's first photograph is one of OPENING. Its last is a wide view too.
- THE FIRST TWO LINES ARE THE FILM'S FACE: their photographs are taken outside and by day — no dusk, no night, no room — and none of them is marked (SOFT).
- A photograph marked (SOFT) is a small picture that looks blurred when it fills a phone: take it only where the line's place has no other, and never two of them under one line.
- Read each photograph's description: do not put a picture under words it does not show.
- The number in brackets is how good a picture it is, 1 the best. Of two that fit a line, take the higher; one under ${STRONG.toFixed(2)} only when nothing else shows what the line says.

CARDS
- What the voice says, the screen prints: every figure a line says gets a card on the photograph that is on screen as it is said. One card a photograph. The two ends of a range are ONE card: {"type":"stat","big":"$230K–$740K","label":"typical home · East Point to Brookhaven","source":"Zillow, 2026","said":"$230,000"}.
- A card is a figure. A line that says none — a part of the area, a weekend — has no card.
- A figure's card is {"type":"stat","big":"$460K","label":"Marietta · typical home","source":"Zillow, 2026","said":"$460,000"}: "big" at most 12 characters, "label" the city or the thing first, "said" the exact words of the line that say it.

THE OPENING
${research.opening ?? 'Open on what divides the area — the thing a newcomer must understand first.'}
OPENING photographs, the best first: ${areaOpenings(places)
    .map((p) => short(p.id))
    .join(', ')}

THE PARTS OF THE AREA
${parts}

FACTS
${facts}${onPage}

PLACES AND THEIR PHOTOGRAPHS
${offered}

Answer with only this JSON:
{"lines":[{"chapter":"where","say":"…","shots":[{"photo":"1a2b3c4d"},{"photo":"…","callout":{"type":"stat","big":"…","label":"…","source":"…","said":"…"}}]}]}`;
}

/**
 * What the writer is told when a film is TOLD AGAIN (phase1429): its
 * photographs were looked at and passed, so they stay — the same ones, in the
 * same order, under the same lines — and only what is said over them is
 * written anew. PURE.
 */
export function keptPhotographs(
  lines: readonly DraftLine[],
  byShort: ReadonlyMap<string, PoolPhoto>,
): string {
  const rows = lines.map((line, i) => {
    const shots = (line.shots ?? []).map((s) => {
      const p = byShort.get(short(s.photo ?? ''));
      return `${short(s.photo ?? '')}${p ? ` (${p.place})` : ''}`;
    });
    return `${i + 1}. [${line.chapter ?? ''}] ${shots.join(' · ')}`;
  });
  return `

THE PHOTOGRAPHS ARE ALREADY CHOSEN
This film has been made once, and its photographs were looked at and passed. They stay: the same ${lines.length} lines, each over the photographs it has here, in this order. Write every line anew FOR ITS PHOTOGRAPHS — the cities and places a line names are the ones its photographs show, by what PLACES says of each — and give each line back with exactly these photographs. What is said of choosing photographs above does not apply.
${rows.join('\n')}`;
}

/** A line told again over the photographs it had: the writer's words and cards, the film's own pictures. PURE. */
export function overKeptPhotographs(
  written: readonly DraftLine[],
  kept: readonly DraftLine[],
): DraftLine[] | null {
  if (written.length !== kept.length) return null;
  return kept.map((was, i) => {
    const now = written[i] as DraftLine;
    const cards = (now.shots ?? []).flatMap((s) => (s.callout ? [s.callout] : []));
    return {
      ...now,
      chapter: was.chapter,
      // The cards ride on the line's photographs; `cardsInOrder` puts each where its words fall.
      shots: (was.shots ?? []).map(({ callout: _was, ...shot }, j) => ({
        ...shot,
        ...(cards[j] ? { callout: cards[j] } : {}),
      })),
    } as DraftLine;
  });
}

/**
 * The draft made a film's lines: a chapter the film does not have is the
 * chapter before it; a photograph that is not one offered, is used already or
 * is a place's fourth is left out; a line left with none is left out; and the
 * chapters are told together, in the film's order. PURE.
 */
export function settleAreaLines(
  draft: readonly DraftLine[],
  byShort: ReadonlyMap<string, PoolPhoto>,
): { lines: DraftLine[]; notes: string[] } {
  const notes: string[] = [];
  const used = new Set<string>();
  const ofPlace = new Map<string, number>();
  let chapter: string | undefined;
  const kept: DraftLine[] = [];
  for (const [i, line] of draft.entries()) {
    if ((AREA_FILM_CHAPTERS as readonly string[]).includes(line.chapter ?? '')) {
      chapter = line.chapter;
    }
    const shots = (line.shots ?? []).filter((shot) => {
      const photo = byShort.get(shot.photo ?? '');
      if (!photo) {
        notes.push(`line ${i + 1}: photo ${shot.photo ?? '(none)'} is not one offered — left out`);
        return false;
      }
      if (used.has(photo.id)) {
        notes.push(`line ${i + 1}: photo ${short(photo.id)} is shown already — left out`);
        return false;
      }
      const count = ofPlace.get(photo.poiId) ?? 0;
      if (count >= PLACE_PICTURES) {
        notes.push(
          `line ${i + 1}: a ${count + 1}th picture of ${photo.place} — left out (${PLACE_PICTURES} of a place)`,
        );
        return false;
      }
      used.add(photo.id);
      ofPlace.set(photo.poiId, count + 1);
      return true;
    });
    if (!line.say?.trim() || !chapter || shots.length === 0) {
      notes.push(
        `line ${i + 1} left out: ${!line.say?.trim() ? 'no words' : !chapter ? 'no chapter' : 'no photograph'}`,
      );
      continue;
    }
    kept.push({ ...line, chapter, shots: shots.slice(0, 4) });
  }
  const order = (c: string | undefined) =>
    (AREA_FILM_CHAPTERS as readonly string[]).indexOf(c ?? '');
  // Stable: lines keep their order inside a chapter.
  const lines = kept
    .map((line, i) => ({ line, i }))
    .sort((a, b) => order(a.line.chapter) - order(b.line.chapter) || a.i - b.i)
    .map(({ line }) => line);
  return { lines, notes };
}

/**
 * An area's `profile`, in a city's shape. Only `film` is real: an area has no page yet
 * (owner 2026-12-24: 「先做视频本身 review过后再做explore 页面」), so the page's
 * parts are empty until that page is made.
 */
function areaProfile(area: { name: string; state: string }, research: AreaResearch, film: unknown) {
  const line = (
    research.opening ?? `${area.name}: where to live, what it costs, how you get around.`
  ).slice(0, 140);
  const none = { name: 'not written yet' };
  return cityProfileSchema.safeParse({
    tagline: line,
    summary: line,
    locationNote: area.state,
    rankings: [],
    stats: [],
    compare: { against: area.state, rows: [], source: none },
    history: [],
    growth: { series: [], takeaway: '', source: none },
    education: { schools: [], measure: 'not written yet', rows: [], note: '' },
    gettingAround: [],
    planning: [],
    sources: [],
    film,
  });
}

export async function runAreaScript(
  sb: TourDb,
  run: RunRow,
  /**
   * `keepLines`: the script the run holds is kept as written — every line, its
   * pictures and their cards — and only its opening is chosen again by the
   * rule as it stands now (`reopened`). The writer is not called.
   *
   * `keepPhotos`: the film is told again over the photographs it has — the
   * same ones in the same order under the same lines (`keptPhotographs`); the
   * writer writes what is said and its cards, and chooses no picture.
   */
  opts: { keepLines?: boolean; keepPhotos?: boolean } = {},
) {
  if (run.scope.kind !== 'area') {
    return { error: 'not_supported', message: "This script is an area film's step." };
  }
  const { data: area } = await sb
    .from(cityTablesOf(run.scope).place)
    .select('id, slug, name, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!area) return { error: 'not_found', message: 'No such area.' };
  const answered = (
    run.step_results.agent_research as
      | { agents?: { gemini_a?: { parsed?: { area?: unknown } | null } } }
      | undefined
  )?.agents?.gemini_a?.parsed?.area;
  if (!answered) return { error: 'no_research', message: 'Run the research step first.' };
  const research = parseAreaResearch(answered);
  const resolved = (run.step_results.resolve as { area_places?: AreaPlace[] } | undefined)
    ?.area_places;
  if (!resolved?.length) return { error: 'no_resolved', message: 'Run the resolve step first.' };

  const pool = await readCityPhotoPool(
    sb,
    run.entity_id,
    area.name,
    (run.step_results.fingerprint as { scenes?: SceneMap } | undefined)?.scenes,
    run.scope,
  );
  const borrowed = run.step_results.listings as
    | { homes?: AreaHome[]; lent?: AreaLentPlace[] }
    | undefined;
  const places = areaScriptPlaces(resolved, pool, borrowed?.homes, borrowed?.lent);
  const offered = places.flatMap((p) => p.photos);
  if (offered.length < MIN_POOL) {
    return {
      error: 'too_few_photos',
      message: `${offered.length} usable photo(s) of ${places.length} place(s) in ${area.name} — too few for a film of pictures (${MIN_POOL} at least). Run photos and tag first.`,
    };
  }
  // Every usable photograph by its short id: one a kept film shows may not be the one its scene offers now.
  const byShort = new Map([...pool, ...offered].map((p) => [short(p.id), p]));
  const filmPhotos: FilmPhoto[] = pool.map((p) => ({
    id: p.id,
    poiId: p.poiId,
    poiName: p.place,
    bucket: p.bucket,
    width: p.width,
    height: p.height,
    seedanceReady: false,
    ...(p.rejected ? { rejected: p.rejected } : {}),
  }));
  const state = area.state ?? 'GA';
  // What the area's page prints, where it was asked: the film is written from the research and from these.
  const page = areaPageFacts(await readFactsOf(sb as never, 'area', run.entity_id));
  const prompt = areaScriptPrompt({ area: area.name, state, research, places, page });

  const held = (run.step_results.script as { film?: { lines?: DraftLine[] } } | undefined)?.film
    ?.lines;
  const kept = opts.keepLines ? held : undefined;
  const pictures = opts.keepPhotos ? held : undefined;
  if ((opts.keepLines || opts.keepPhotos) && !held?.length) {
    return { error: 'no_script', message: 'This run holds no script to keep: run script first.' };
  }

  let callError: string | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    let lines: DraftLine[];
    let notes: string[];
    let draft: { lines?: DraftLine[] } | null = null;
    if (kept?.length) {
      // The lines as written, with their pictures and cards: only the opening is chosen again.
      lines = reopened(kept, areaOpenings(places));
      notes = [];
    } else {
      let text: string;
      try {
        text = (
          await runCodex(pictures ? prompt + keptPhotographs(pictures, byShort) : prompt, {
            model: RESEARCH_CODEX_MODEL,
            search: false,
            label: `script ${run.entity_id}`,
            place: area.name,
          })
        ).text;
      } catch (err) {
        callError = (err as Error).message.slice(-400);
        continue;
      }
      draft = jsonIn(text) as { lines?: DraftLine[] } | null;
      if (!draft?.lines?.length) {
        callError = 'the answer held no lines';
        continue;
      }
      if (pictures) {
        const over = overKeptPhotographs(draft.lines, pictures);
        if (!over) {
          callError = `the answer held ${draft.lines.length} lines for the film's ${pictures.length}`;
          continue;
        }
        lines = cardsInOrder(over);
        notes = [];
      } else {
        // No more than two pictures of one place under a line, as in a city's film.
        const settled = settleAreaLines(
          twoAPlace(draft.lines, (photo) => byShort.get(photo)?.poiId),
          byShort,
        );
        // Every figure said is printed (owner 2026-12-25: 「显示的数字以及文字不够多 没有跟上
        // 旁白介绍的」) — a city film's count of cards (`paceCards`) is not an area's.
        lines = cardsInOrder(unhurried(openOnAView(settled.lines, areaOpenings(places))));
        notes = [...settled.notes];
      }
    }
    const filmOf = (ls: readonly DraftLine[]) =>
      areaProfile({ name: area.name, state }, research, {
        lines: ls.map((l) => storedLine(l, byShort, area.name)),
      });
    // A film past its length gives up the last line of its longest chapter,
    // never a chapter's second: the draft is not sent back.
    for (;;) {
      const trial = filmOf(lines);
      if (!trial.success) break;
      const seconds = buildCityFilm({ profile: trial.data, photos: filmPhotos }).seconds;
      if (seconds <= MAX_FILM_S) break;
      const count = (c: string | undefined) => lines.filter((l) => l.chapter === c).length;
      const longest = [...AREA_FILM_CHAPTERS].sort((a, b) => count(b) - count(a))[0];
      if (count(longest) <= 2) break;
      const drop = lines.findLastIndex((l) => l.chapter === longest);
      notes.push(
        `line ${drop + 1} ("${(lines[drop]?.say ?? '').slice(0, 60)}…") left out — the film ran ${Math.round(seconds)} s, past ${MAX_FILM_S}`,
      );
      lines = lines.filter((_, i) => i !== drop);
    }
    const profile = filmOf(lines);
    if (!profile.success) {
      const problems = profile.error.issues
        .slice(0, 12)
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`);
      await saveStep(sb, run, 'script', { error: 'script_refused', problems, draft });
      return {
        error: 'script_refused',
        message: `the draft cannot be a film — stopped for review:\n  ${problems.join('\n  ')}`,
      };
    }
    const data = profile.data;
    const cut = buildCityFilm({ profile: data, photos: filmPhotos });
    // A temperature a count is of ("days reach 90°F") is its measure, not a figure.
    const figures = lines.reduce(
      (n, l) => n + (l.say?.match(/\d[\d,.]*\b(?!\s?°)/g)?.length ?? 0),
      0,
    );
    if (figures > MAX_FIGURES)
      notes.push(`${figures} figures said — a film says ${MAX_FIGURES} at most`);
    notes.push(
      ...cut.problems,
      ...unknownFigures(lines, [
        ...research.facts,
        ...schoolFacts(research.schools),
        ...page.map(asFact),
      ]).map((n) => `a figure the facts do not hold: ${n}`),
    );
    if (notes.length > 0) console.warn(`[script] notes: ${notes.join(' | ')}`);
    const summary = {
      lines: data.film.lines.length,
      shots: cut.shots.length,
      seconds: Math.round(cut.seconds),
      places: new Set(
        data.film.lines.flatMap((l) => l.shots.flatMap((s) => byShort.get(s.photo)?.poiId ?? [])),
      ).size,
      order: sectionOrder(data.film.lines).join(' → '),
      offered: { places: places.length, photos: offered.length },
      // None for a script kept as written: nothing was asked.
      attempts: kept?.length ? 0 : attempt + 1,
      warnings: cut.warnings,
      notes,
      said: data.film.lines.map((l) => ({
        chapter: l.chapter ?? null,
        say: l.say,
        shots: l.shots.length,
      })),
    };
    // A draft on its run, as a city's is (phase1308): the area's row takes it
    // when a cut is asked for. An area has no `profile` step, so the page's
    // stand-in parts are kept beside the film for a row that has none.
    const { film, ...fundamentals } = data;
    await saveStep(sb, run, 'script', { ...summary, film, fundamentals });
    return { ok: true, ...summary };
  }
  await saveStep(sb, run, 'script', { error: 'script_refused', problems: [callError] });
  return {
    error: 'script_refused',
    message: `the writer's call failed — no draft: ${callError}`,
  };
}
