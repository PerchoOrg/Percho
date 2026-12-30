/**
 * `section` (phase955): rewrite ONE section of a city film — Overview,
 * Schools, Homes, Commute or Life — and leave the other four as they are,
 * word for word, photo for photo, card for card.
 *
 * Owner 2026-12-11: 「城市的五个部分可以独立编辑照片和配音和字幕 然后再拼凑在
 * 一起 然后再加音乐吗 这样每次修改的成本就很小」. A whole-film `script` run
 * rewrote all eleven lines to change one thing (Lawrenceville v2 → v3 changed
 * lines nobody had asked about). The film already stores its lines by chapter,
 * so a section is the run of lines whose chapters fall in it; this step asks
 * for that run alone, with the rest of the film as context, and splices it
 * back. The lines kept keep their voice (narration is stored per line, by
 * voice + words), so the cut re-voices only the section rewritten.
 *
 *   pnpm tour <slug> --city --steps section,plan,generate,assemble --run <id> \
 *     --section homes [--notes "what to change"]
 *
 * One call to the writer (the Codex plan's, `askLong`), one attempt. The code-side rules
 * the whole script applies run on the new lines: three shots of a place a line,
 * photos in the order they are named, cards timed to their words and paced, a
 * figure once in the film.
 */
import { askLong } from '@/lib/cities/ask';
import { CITY_FILM_SECTIONS, sectionOf } from '@/lib/cities/chapters';
import { filmScriptSchema } from '@/lib/cities/film-draft';
import { highlightsOf } from '@/lib/cities/highlights';
import { type SceneMap, readCityPhotoPool } from '@/lib/cities/photo-pool';
import { RESEARCH_CODEX_MODEL } from '@/lib/insights/codex';
import { PLACE_PICTURES } from '../tour-orchestrator/told-script';
import { readScript, storeScript } from './city-draft';
import { cityFundamentalsSchema } from './city-profile';
import {
  CARD_KIT,
  type DraftLine,
  type ScriptPlace,
  blankBanded,
  closingReserve,
  commuteViews,
  fillStills,
  orderBySaying,
  paceCards,
  schoolsRule,
  scriptPlaces,
  settleEnds,
  storedLine,
  threeAPlace,
  timeCallouts,
  unhurried,
  unknownFigures,
  withClosing,
  withShownSchools,
} from './city-script';
import { type RunRow, type TourDb, saveStep } from './shared';

/** The section a name means — its key ("homes") or label ("Homes"). PURE. */
export function sectionNamed(name: string): (typeof CITY_FILM_SECTIONS)[number] | null {
  const want = name.trim().toLowerCase();
  return CITY_FILM_SECTIONS.find((s) => s.key === want || s.label.toLowerCase() === want) ?? null;
}

/**
 * Where a section's lines sit in the film: the first and one past the last.
 * Null when the film has no line in it, or its lines are not one block. PURE.
 */
export function sectionRange(
  lines: ReadonlyArray<{ chapter?: string }>,
  key: string,
): { start: number; end: number } | null {
  const at = lines.flatMap((l, i) => (l.chapter && sectionOf(l.chapter)?.key === key ? [i] : []));
  const start = at[0];
  const last = at[at.length - 1];
  if (start === undefined || last === undefined || last - start + 1 !== at.length) return null;
  return { start, end: last + 1 };
}

/**
 * The new lines' cards that the rest of the film already shows — a figure
 * once in the film — taken off. PURE.
 */
export function dropShownCards<L extends DraftLine>(
  lines: readonly L[],
  rest: readonly DraftLine[],
): L[] {
  const shown = new Set(
    rest.flatMap((l) => (l.shots ?? []).flatMap((s) => (s.callout ? [String(s.callout.big)] : []))),
  );
  return lines.map((line) => ({
    ...line,
    shots: (line.shots ?? []).map((sh) =>
      sh.callout && shown.has(String(sh.callout.big)) ? { ...sh, callout: undefined } : sh,
    ),
  }));
}

export function sectionPrompt(input: {
  city: string;
  state: string;
  section: (typeof CITY_FILM_SECTIONS)[number];
  film: ReadonlyArray<{ say: string; chapter?: string }>;
  range: { start: number; end: number };
  facts: unknown;
  places: readonly ScriptPlace[];
  short: (id: string) => string;
  schools: string;
  photoless: readonly string[];
  notes?: string;
}): string {
  const n = input.range.end - input.range.start;
  const place = (p: ScriptPlace) =>
    `[${p.key}] ${p.name}${p.general ? ' — general views of the city' : ''}\n  ${
      p.fact ? `FACT: ${p.fact}` : 'no checked fact — show it; say only what its photos show'
    }\n${p.photos.map((ph) => `  ${input.short(ph.id)} | ${ph.description.slice(0, 130)}`).join('\n')}`;
  return `A film about ${input.city}, ${input.state}, for someone deciding whether to buy a home there, is spoken over photographs of the city's places. Rewrite ONLY its ${input.section.label} section — the lines marked >> below. Every other line stays exactly as it is; yours must follow on from the line before and lead into the line after.

THE FILM
${input.film
  .map(
    (l, i) =>
      `${i >= input.range.start && i < input.range.end ? '>>' : '  '} ${i + 1}. [${l.chapter ?? ''}] ${l.say}`,
  )
  .join('\n')}
${input.notes ? `\nTHE OWNER ASKS: ${input.notes}\n` : ''}
Return ONLY JSON:
{ "lines": [ { "say": "one spoken line", "chapter": "${input.section.chapters[0]}", "shots": [ { "photo": "8-character id from PLACES", "callout": { "type": "stat", "big": "$350,600", "label": "median home value · 1.2× Georgia", "source": "U.S. Census Bureau, ACS 2020–2024", "said": "the words of the line that say it, copied exactly" } } ] } ] }

THE SECTION
- ${n} line${n === 1 ? '' : 's'} (${Math.max(2, n - 1)} to ${n + 1}), each 16 to 24 words: plain sentences a person would say aloud to a friend, not a brochure. "chapter" is one of: ${input.section.chapters.join(', ')}.
- Every line is ABOUT A PLACE in PLACES and is spoken over that place's photos, one for every 9 words or so — a picture changes about every four seconds. At most ${PLACE_PICTURES} of one place, each showing something else of it. A photo is used once. Pictures with people doing something there come first. Name the place the line is over.
- WHAT IS SAID IS WHAT IS ON SCREEN: a line's photos play in the order its words name them. Never speak of a place or a number over another place's picture.
- NEVER DESCRIBE THE PICTURE: say what cannot be seen — what the place is, what it means for living here.
${input.schools}${
  input.photoless.length
    ? `\n- Never name these places — the film has no photo of them: ${input.photoless.join('; ')}.`
    : ''
}
- No praise words (vibrant, charming, thriving, nestled, boasts, beloved). Nothing about who lives there. No crime or safety claims.

SAYING NUMBERS
- Aloud, a figure is ROUNDED and in words ("about three hundred fifty thousand dollars"); a year in digits. A drive time "~53 min · 78 at rush" is off-peak first, rush hour second — say which.
- The exact figure goes on the CALLOUT, only a figure its line says aloud, from FACTS or a place's FACT, with its source: "big" at most 12 characters, "label" at most 64, "source" at most 48. Never a year; a figure the rest of the film already shows is not shown again.
${CARD_KIT}

FACTS — say nothing that is not here, under a place, or visible in a photo's description.
${JSON.stringify(input.facts)}

PLACES — id | what the photo shows (the places other sections already use are not offered)
${input.places.map(place).join('\n')}`;
}

export async function runCitySection(
  sb: TourDb,
  run: RunRow,
  opts: { section?: string; notes?: string },
) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A section is a city film's step." };
  }
  const section = opts.section ? sectionNamed(opts.section) : null;
  if (!section) {
    return {
      error: 'no_section',
      message: `--section is one of ${CITY_FILM_SECTIONS.map((s) => s.key).join(', ')}`,
    };
  }
  const fundamentals = cityFundamentalsSchema.safeParse(
    (run.step_results.profile as { fundamentals?: unknown } | undefined)?.fundamentals,
  );
  const { data: city } = await sb
    .from('cities')
    .select('id, name, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  // The script where it is kept: the run's draft, or the row of a run from
  // before drafts (phase1308).
  const script = await readScript(sb, run);
  if (!city || !script || !fundamentals.success) {
    return { error: 'no_script', message: 'Run the profile and script steps first.' };
  }
  const film = script.film.lines;
  const range = sectionRange(film, section.key);
  if (!range) {
    return {
      error: 'no_section',
      message: `the film has no ${section.label} section in one block`,
    };
  }
  const rest = [...film.slice(0, range.start), ...film.slice(range.end)];

  const pool = await readCityPhotoPool(
    sb,
    run.entity_id,
    city.name,
    (run.step_results.fingerprint as { scenes?: SceneMap } | undefined)?.scenes,
  );
  const highlights = highlightsOf(run.step_results);
  const found = new Set(
    Object.values(
      (run.step_results.shots as { beat_places?: Record<string, string[]> } | undefined)
        ?.beat_places ?? {},
    ).flat(),
  );
  const short = (id: string) => id.slice(0, 8);
  const all = scriptPlaces(pool, highlights, city.name, found);
  const aerials = commuteViews(pool);
  const byShort = new Map(
    [...aerials, ...all.flatMap((p) => p.photos)].map((ph) => [short(ph.id), ph]),
  );
  // A place told elsewhere in the film is not offered again (a place is told
  // under one line); the city's general views are, less the photos used.
  const usedPhotos = new Set(rest.flatMap((l) => l.shots.map((s) => s.photo)));
  const usedPlaces = new Set(
    [...usedPhotos].flatMap((id) => {
      const ph = byShort.get(id);
      return ph ? [ph.poiId] : [];
    }),
  );
  const places = all
    .filter((p) => p.general || !usedPlaces.has(p.poiId))
    .map((p) => ({ ...p, photos: p.photos.filter((ph) => !usedPhotos.has(short(ph.id))) }))
    .filter((p) => p.photos.length > 0)
    .map((p, i) => ({ ...p, key: String(i + 1) }));
  const facts = {
    ...withShownSchools(fundamentals.data, places, city.name),
    places: places.flatMap((p) => (p.fact ? [{ place: p.name, fact: p.fact }] : [])),
  };
  const photoless = highlights
    .filter((h) => !all.some((p) => p.name === h.name))
    .map((h) => h.name);

  const asked = await askLong(
    sectionPrompt({
      city: city.name,
      state: city.state,
      section,
      film,
      range,
      facts,
      places,
      short,
      schools: section.key === 'schools' ? schoolsRule(places) : '',
      photoless,
      ...(opts.notes ? { notes: opts.notes } : {}),
    }),
    {
      model: RESEARCH_CODEX_MODEL,
      label: `section ${run.id}`,
      place: city.name,
    },
  );
  if (!asked.ok) return { error: 'section_failed', message: asked.error };
  const written = ((asked.value as { lines?: DraftLine[] }).lines ?? []).map((l) => ({
    ...l,
    // A line put in another section's chapter stays in this one.
    chapter:
      l.chapter && (section.chapters as readonly string[]).includes(l.chapter)
        ? l.chapter
        : section.chapters[0],
  }));
  if (written.length === 0) return { error: 'section_failed', message: 'the writer gave no lines' };

  // The code-side rules on the new lines only — the kept lines are not touched.
  const shownBy = (photo: string) =>
    places.find((p) => !p.general && p.photos.some((ph) => short(ph.id) === photo));
  let lines = orderBySaying(
    fillStills(
      unhurried(
        threeAPlace(written, (photo) => shownBy(photo)?.poiId),
        1,
      ),
      places,
      short,
      aerials.filter((ph) => !usedPhotos.has(short(ph.id))),
    ),
    places,
    short,
    city.name,
  );
  const first = range.start === 0;
  const last = range.end === film.length;
  if (first || last) {
    const blanked = await blankBanded(
      sb,
      places.flatMap((p) => p.photos.map((ph) => ph.id)),
    );
    if (last) lines = withClosing(lines, closingReserve(places, blanked, city.name), short);
    // The opening and closing pictures are settled over the section alone:
    // a section in the middle has neither.
    const settled = settleEnds(lines, places, short, blanked, city.name);
    lines = settled.map((l, i) => ({
      ...l,
      shots: (first && i === 0) || (last && i === settled.length - 1) ? l.shots : lines[i]?.shots,
    }));
  }
  const timed = timeCallouts(lines, (photo) => shownBy(photo)?.name, city.name);
  lines = paceCards(dropShownCards(timed, rest));

  const next = filmScriptSchema.safeParse({
    ...script.film,
    lines: [
      ...film.slice(0, range.start),
      ...lines.map((l) => storedLine(l, byShort, city.name)),
      ...film.slice(range.end),
    ],
  });
  if (!next.success) {
    const problems = next.error.issues
      .slice(0, 12)
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    await saveStep(sb, run, 'section', {
      error: 'section_refused',
      section: section.key,
      problems,
      draft: written,
    });
    return {
      error: 'section_refused',
      message: `the ${section.label} lines did not pass — stopped for review:\n  ${problems.join('\n  ')}`,
    };
  }
  await storeScript(sb, run, script.from, next.data);
  const summary = {
    section: section.key,
    before: film.slice(range.start, range.end).map((l) => l.say),
    after: lines.map((l) => l.say ?? ''),
    cards: lines.flatMap((l) =>
      (l.shots ?? []).flatMap((s) => (s.callout ? [String(s.callout.big)] : [])),
    ),
    kept: rest.length,
    // What the rules find, not acted on (phase905).
    notes: unknownFigures(lines, facts),
  };
  await saveStep(sb, run, 'section', summary);
  return { ok: true, ...summary };
}
