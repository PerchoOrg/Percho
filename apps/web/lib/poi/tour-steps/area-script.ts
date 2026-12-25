/**
 * `script` for an AREA film (phase1262): the lines and the photographs under
 * them, written from the area's research and the photos its places hold.
 *
 * An area — "Greater Atlanta" — is told to someone moving there, in five
 * chapters of its own (`AREA_FILM_SECTIONS`; owner 2026-12-24: 「这五章可以作为
 * 影片」). Everything after this step is a city film's: the script is stored
 * as `cities.profile.film`, and `plan`, the clips and the cut read it as they
 * read a city's — the tour's own orchestration, never a second one.
 *
 * What is this film's own, and the owner's:
 *   · a picture every three or four seconds — his word on the sample drawn
 *     with a sentence a picture: 「字幕怎么那么多？是不是照片太少？」;
 *   · no more than three pictures of one place (2026-12-24, of every film);
 *   · what a place costs you is not said — 「不用在片子里刻意说缺点 我们有facts
 *     部分」 — and neither is who lives there or whether it is safe.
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
} from '@/lib/cities/area-research';
import { jsonIn } from '@/lib/cities/ask';
import { AREA_FILM_CHAPTERS, AREA_FILM_SECTIONS, sectionOrder } from '@/lib/cities/chapters';
import { type FilmPhoto, buildCityFilm } from '@/lib/cities/film';
import { type PoolPhoto, type SceneMap, readCityPhotoPool } from '@/lib/cities/photo-pool';
import { RESEARCH_CODEX_MODEL, runCodex } from '@/lib/insights/codex';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import type { AreaHome } from './area-homes';
import {
  type DraftLine,
  isWideView,
  offeredPhotos,
  paceCards,
  showsHomes,
  storedLine,
  timeCallouts,
  unknownFigures,
  writeProfile,
} from './city-script';
import { type RunRow, type TourDb, saveStep } from './shared';

/** Photos of one place the writer is offered. */
const PHOTOS_PER_PLACE = 4;
/** The fewest offered photos a film can be written from: thirty pictures and a choice. */
const MIN_POOL = 30;
/** The most pictures of one place in a film (owner 2026-12-24: 「同一个地方不要超过三张」). */
export const PLACE_PICTURES = 3;
/** A film runs to here and no further — under two minutes: a line of its longest chapter is left out past it. */
const MAX_FILM_S = 120;
const ATTEMPTS = 2;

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
export function areaScriptPlaces(
  places: readonly AreaPlace[],
  pool: readonly PoolPhoto[],
  /** Filmed communities lent for the Budget chapter (`area-homes.ts`): only their photos of homes. */
  homes: readonly AreaHome[] = [],
): AreaScriptPlace[] {
  const lent = homes.flatMap((home): AreaScriptPlace[] => {
    const own = pool.filter(
      (p) => p.usable && p.poiId === home.poi_id && showsHomes(p.description),
    );
    const photos = offeredPhotos(own, PLACE_PICTURES);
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
  const found = places.flatMap((place): AreaScriptPlace[] => {
    if (!place.place_id) return [];
    const own = pool.filter((p) => p.usable && p.placeId === place.place_id);
    const photos = offeredPhotos(own, PHOTOS_PER_PLACE);
    return photos.length
      ? [{ name: place.name, city: place.city, chapter: place.chapter, shows: place.shows, photos }]
      : [];
  });
  return [...found, ...lent];
}

const short = (id: string) => id.slice(0, 8);

export function areaScriptPrompt(input: {
  area: string;
  state: string;
  research: AreaResearch;
  places: readonly AreaScriptPlace[];
}): string {
  const { area, research, places } = input;
  const sections = AREA_FILM_SECTIONS.map((s) => `${s.chapters[0]} ("${s.label}")`).join(', ');
  const facts = AREA_FILM_CHAPTERS.map(
    (c) =>
      `${c}:\n${research.facts
        .filter((f) => f.chapter === c)
        .map((f) => `  - ${f.fact}${f.figure ? ` [card: ${f.figure}]` : ''} (${f.source})`)
        .join('\n')}`,
  ).join('\n');
  const parts = research.parts
    .map((p) => `  - ${p.name}: ${p.cities.join(', ')} — ${p.known_for}`)
    .join('\n');
  const offered = places
    .map(
      (p) =>
        `${p.name} — ${p.city} [researched for: ${p.chapter}] ${p.shows}\n${p.photos
          .map(
            (ph) =>
              `    ${short(ph.id)}${isWideView(ph.description) ? ' (wide view)' : ''}: ${ph.description}`,
          )
          .join('\n')}`,
    )
    .join('\n');
  return `Write the narration of a short film about ${area} for someone who is moving there from another part of the country and has not chosen where in it to live. It is spoken by one calm voice over photographs. After it they should know how the area divides, roughly which part fits their budget and their drive to work, what living here costs and what a year here is like.

THE FILM
- Five chapters, in this order, each told together: ${sections}.
- Twelve lines: four for "where", two for each of the other chapters. (An area with four parts or fewer: three for "where" and a third for "budget".)
- The film runs about 1 minute 50 seconds: 185 to 195 words in all, counted the ordinary way ("$460,000" is one word). Not fewer — a thin film wastes the pictures — and not more: past two minutes a line is cut. A line is one or two spoken sentences, 14 to 19 words.
- Each chapter's first sentence makes sense to someone who jumped straight to that chapter.

WHAT EACH CHAPTER TELLS
The viewer asked these questions. Answer each from FACTS, and pack two facts into a line where they fit: a line that says one figure wastes their time.
- where: line one, how many people live in the area and how few of them in the core city, and the thing that divides it. Lines two and three, the parts — each by its direction and its highway or water, with the two or three cities that stand for it; every part in THE PARTS is named once across these two lines, three parts to a line if there are six. Line four, if FACTS has it, where the highest-rated public schools are and who rated them; if not, what the parts are like.
- budget: what a home costs at three levels — the lower, the middle, the upper — each with the two or three cities that sit there.
- commute: where the jobs are and how long the rush-hour drive to them is from named cities; then how people get to work (the share driving alone, the average trip) and what rail reaches and what it does not.
- costs: the income tax and the sales tax in one line; what a typical owner pays in property tax, county by county, in the other.
- living: the year's weather — the summer, the winter, the rain; then where weekends go, naming three places.

HOW IT IS SAID
- For the ear. A long number is said short — "6.5 million people", "530,000", never "6,482,182". Money is rounded as people say it — "about $270,000", "around $460,000", never "$268,494" — and a card prints it the same way ("$270K"). A rate, a count of minutes or of days is said as the fact has it, as digits ("4.99 percent", "32 minutes").
- The sentence does not name its source ("Zillow put…", "the Census counted…"): the card carries the source. No "estimated", no "approximately", no year unless the fact is about a date.
- Say only figures that are in FACTS, and build no line on a figure whose source is an agent's or a broker's own page: a government, a transit agency or a data publisher's.
- Plain statements a local would nod at. No selling ("vibrant", "booming", "best", "perfect"), no advice ("you should"), no warnings and no complaints: say what is so and let the figure speak. A fact that sounds like a drawback (a long drive, a hot summer, a high tax) is said as plainly as any other, never dwelt on.
- Never say who lives in a place (no race, ethnicity, nationality, religion, age, income class, "families") and nothing about crime or safety.
- Name the cities. The area's own name is said in the first line and seldom after.

THE PHOTOGRAPHS
- Every line is spoken over THREE photographs (two if nothing else fits; a fourth only under the film's first line): a picture changes every three or four seconds.
- A photograph is of a place the line names, or of a place in a city the line names, or shows the very thing the line says (a train under a line about rail). Give them in the order the line says them.
- A line about what homes cost is spoken over photographs of HOMES, in the cities it names where PLACES has them (the places marked HOMES) — never over a park, a city hall or a market.
- Use the ids from PLACES. Never the same photograph twice in the film, and no more than ${PLACE_PICTURES} photographs of one place in the whole film.
- The film's first photograph is a wide view of the area — a skyline or a view from above. Its last is a wide view too.
- Read each photograph's description: do not put a picture under words it does not show.

CARDS
- A figure the line says can be printed over the photograph that is on screen as it is said. One or two a chapter, the figures a viewer would write down: a home value, a drive in minutes, a tax rate, a count of days.
- A card is {"type":"stat","big":"$460K","label":"typical home, Marietta","source":"Zillow, 2026","said":"$460,000"}: "big" at most 12 characters, "said" the exact words of the line that say the figure.

THE OPENING
${research.opening ?? 'Open on what divides the area — the thing a newcomer must understand first.'}

THE PARTS OF THE AREA
${parts}

FACTS
${facts}

PLACES AND THEIR PHOTOGRAPHS
${offered}

Answer with only this JSON:
{"lines":[{"chapter":"where","say":"…","shots":[{"photo":"1a2b3c4d"},{"photo":"…","callout":{"type":"stat","big":"…","label":"…","source":"…","said":"…"}}]}]}`;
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
 * An area's `cities.profile`. Only `film` is real: an area has no page yet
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

export async function runAreaScript(sb: TourDb, run: RunRow) {
  const { data: area } = await sb
    .from('cities')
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
  );
  const places = areaScriptPlaces(
    resolved,
    pool,
    (run.step_results.listings as { homes?: AreaHome[] } | undefined)?.homes,
  );
  const offered = places.flatMap((p) => p.photos);
  if (offered.length < MIN_POOL) {
    return {
      error: 'too_few_photos',
      message: `${offered.length} usable photo(s) of ${places.length} place(s) in ${area.name} — too few for a film of pictures (${MIN_POOL} at least). Run photos and tag first.`,
    };
  }
  const byShort = new Map(offered.map((p) => [short(p.id), p]));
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
  const prompt = areaScriptPrompt({ area: area.name, state, research, places });

  let callError: string | null = null;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    let text: string;
    try {
      text = (
        await runCodex(prompt, {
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
    const draft = jsonIn(text) as { lines?: DraftLine[] } | null;
    if (!draft?.lines?.length) {
      callError = 'the answer held no lines';
      continue;
    }
    const settled = settleAreaLines(draft.lines, byShort);
    let lines = paceCards(timeCallouts(settled.lines));
    const notes = [...settled.notes];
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
    notes.push(
      ...cut.problems,
      ...unknownFigures(lines, research.facts).map((n) => `a figure the facts do not hold: ${n}`),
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
      attempts: attempt + 1,
      warnings: cut.warnings,
      notes,
      said: data.film.lines.map((l) => ({
        chapter: l.chapter ?? null,
        say: l.say,
        shots: l.shots.length,
      })),
    };
    await writeProfile(sb, run.entity_id, data);
    await saveStep(sb, run, 'script', summary);
    return { ok: true, ...summary };
  }
  await saveStep(sb, run, 'script', { error: 'script_refused', problems: [callError] });
  return {
    error: 'script_refused',
    message: `the writer's call failed — no draft: ${callError}`,
  };
}
