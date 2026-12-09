/**
 * `script` step — a city film's lines, written by the pipeline (phase843).
 * City films only; runs after `profile` and `tag`.
 *
 * A city film is its script (`city-plan.ts`): spoken lines, each over the
 * photographs it is about. Until now a person wrote every line and chose every
 * photo. This step does both, inside the rules the owner set for those eight
 * hand-written films:
 *
 *   - every line is spoken over a photo of what it says, and a photo plays once;
 *   - the film is told in chapters — Overview, Schools, Homes, Commute, Life —
 *     each one block and at least 15% of the film (`buildCityFilm` refuses
 *     anything else, and its refusals go back to the writer);
 *   - one to two minutes; the city's history is one line unless it is the story;
 *   - not a template: what leads is whatever is true of THIS city only.
 *
 * What it may SAY is the `profile` step's checked facts and what the photos'
 * own descriptions show — a figure in a line or a callout that is not in the
 * profile is refused (`unknownFigures`), and a second call that cannot search
 * reads the lines against the facts and names anything unsupported.
 *
 * The photos offered are the city's own, less what a community film would not
 * show either (`isEditorialReject`, `showsPeople`, a rejection for this city).
 * On success the whole profile — fundamentals and film — is stored on the
 * city, and `plan` cuts it like any city film.
 */
import { askJson } from '@/lib/cities/ask';
import { type FilmPhoto, buildCityFilm } from '@/lib/cities/film';
import { cityVerdict } from '@/lib/cities/photo-verdict';
import { readCityVerdictRows } from '@/lib/cities/photo-verdict-store';
import type { Json } from '@/lib/supabase/database.types';
import { readAllPages } from '@/lib/supabase/paginate';
import { type CityProfile, cityProfileSchema } from '@/lib/zod/city-profile';
import { cityFundamentalsSchema } from './city-profile';
import { type RunRow, type TourDb, asJson, mustWrite, saveStep } from './shared';
import { isEditorialReject, showsPeople } from './shots';

const MAX_PHOTOS_OFFERED = 160;
/** A first draft and up to six repairs of it: Roswell needed five once. */
const ATTEMPTS = 7;

interface DraftLine {
  say?: string;
  chapter?: string;
  shots?: Array<{ photo?: string; weight?: number; callout?: Record<string, unknown> }>;
}

/** Every run of digits in a text, thousands separators closed up. PURE. */
export function figuresIn(text: string): string[] {
  return (text.replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).filter(
    (n) => n.length >= 2,
  );
}

/**
 * Figures a script states that the facts do not hold — in a line or on a
 * callout. A film may round ("six hundred thousand") in words; a number it
 * prints or says in digits has to be one the profile carries. PURE.
 */
export function unknownFigures(lines: readonly DraftLine[], facts: unknown): string[] {
  const known = new Set(figuresIn(JSON.stringify(facts)));
  const out: string[] = [];
  lines.forEach((line, i) => {
    const stated = [
      ...figuresIn(line.say ?? ''),
      ...(line.shots ?? []).flatMap((s) => figuresIn(JSON.stringify(s.callout ?? {}))),
    ];
    for (const n of new Set(stated)) {
      if (!known.has(n)) out.push(`line ${i + 1} states ${n}, which is not in the facts`);
    }
  });
  return out;
}

function scriptPrompt(input: {
  city: string;
  state: string;
  facts: unknown;
  signature: { name?: string; what?: string } | null;
  photos: Array<{ id: string; place: string; kind: string; shows: string }>;
  problems: string[];
  /** The refused draft, so a repair changes what was wrong and keeps the rest. */
  last: string | null;
}): string {
  return `Write the narration of a one-to-two-minute film about ${input.city}, ${input.state}, for someone deciding whether to buy a home there. It is spoken over photographs.

Return ONLY JSON:
{ "signature": "optional — the chips' name for the 'signature' chapter, at most 14 characters",
  "lines": [ { "say": "one spoken line, at most 26 words", "chapter": "overview", "shots": [ { "photo": "8-character id from PHOTOS", "callout": { "type": "stat", "big": "#3", "label": "in Georgia · Best Places to Live", "source": "U.S. News, 2026" } } ] } ] }

THE FILM
- 10 to 15 lines, each 18 to 26 words. Each line is one or two plain sentences a person would say aloud; write amounts in words ("five hundred sixty-seven thousand dollars"), years in digits.
- Chapters, in this order of sections, each chapter ONE unbroken block:
    Overview section: "overview" first, then any of "signature", "history", "growth", "future"
    "schools"   "homes"   "commute"
    Life section: any of "daily", "outdoor", "downtown", "events"
  "overview", "schools", "homes" and "commute" are required. Every section must be at least 15% of the film, so keep them even: the Overview section has 2 or 3 lines, and Schools, Homes, Commute and Life all have the SAME number of lines — 2 each, or 3 each.
- Open on what is true of this city and no other${input.signature ? ` — for instance ${input.signature.what}` : ''}. Its history is ONE line unless the history is the reason to live there. Do not tour the facts in the order they are listed.
- No praise words (vibrant, charming, thriving, nestled, boasts). Nothing about who lives there. No crime or safety claims.

FACTS — say nothing that is not here or visible in a photo's description. Every figure you say or print must be in FACTS exactly.
${JSON.stringify(input.facts)}

PHOTOS — each line needs 1 to 3, showing what the line says; a photo is used once in the film. Choose by the description. A line about a figure with no place of its own (income, commute time) goes over a photo of the city's streets, homes or roads.
${input.photos.map((p) => `${p.id} | ${p.place} | ${p.kind} | ${p.shows}`).join('\n')}

CALLOUTS — optional, at most one per line, on the shot it belongs to: {"type":"stat","big":"at most 12 characters","label":"at most 64 characters","source":"at most 48 characters"}. Only a figure from FACTS, with its source.${
    input.problems.length
      ? `\n\nYOUR LAST DRAFT WAS REFUSED. Fix exactly these, keep every other line and photo as it was, and return the whole film again:\n- ${input.problems.join('\n- ')}${input.last ? `\n\nTHE REFUSED DRAFT\n${input.last}` : ''}`
      : ''
  }`;
}

export async function runCityScript(
  sb: TourDb,
  run: RunRow,
  /**
   * `dry`: write nothing and return the lines — for trying the writer on a
   * city whose profile was written by hand, given as `fundamentals`.
   */
  opts: { dry?: boolean; fundamentals?: unknown } = {},
) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A script is a city film's step." };
  }
  const saved = run.step_results.profile as
    | { fundamentals?: unknown; signature?: { name?: string; what?: string } | null }
    | undefined;
  const fundamentals = cityFundamentalsSchema.safeParse(opts.fundamentals ?? saved?.fundamentals);
  if (!fundamentals.success) {
    return { error: 'no_profile', message: 'Run the profile step first.' };
  }
  const { data: city } = await sb
    .from('cities')
    .select('id, name, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!city) return { error: 'not_found', message: 'No such city.' };

  // The city's photos, as `planCityFilm` reads them, with what each shows.
  const { data: links } = (await sb
    .from('city_pois')
    .select('poi_id, intent_bucket, pois!inner(display_name)')
    .eq('city_id', run.entity_id)
    .neq('status', 'rejected')) as {
    data: Array<{
      poi_id: string;
      intent_bucket: string | null;
      pois: { display_name: string | null } | null;
    }> | null;
  };
  const placeById = new Map((links ?? []).map((l) => [l.poi_id, l]));
  type PhotoRow = {
    id: string;
    poi_id: string;
    width_px: number | null;
    height_px: number | null;
    status: string | null;
    rejection_reason: string | null;
    ai_score: number | null;
    ai_tags: Json;
    curator_tags: Json;
  };
  type Tags = {
    description?: string;
    tags?: string[];
    usable?: boolean;
    primary_category?: string;
  };
  const tagsOf = (r: PhotoRow) => (r.ai_tags ?? {}) as Tags;
  const rows: PhotoRow[] = [];
  const poiIds = [...placeById.keys()];
  for (let i = 0; i < poiIds.length; i += 100) {
    const chunk = poiIds.slice(i, i + 100);
    rows.push(
      ...(await readAllPages<PhotoRow>((from, to) =>
        sb
          .from('poi_photos')
          .select(
            'id, poi_id, width_px, height_px, status, rejection_reason, ai_score, ai_tags, curator_tags',
          )
          .in('poi_id', chunk)
          .order('id')
          .range(from, to),
      )),
    );
  }
  const verdictRows = await readCityVerdictRows(sb, run.entity_id);
  const usable = rows
    .filter((r) => {
      const tags = tagsOf(r);
      return (
        !!tags.description &&
        tags.usable !== false &&
        cityVerdict(r, verdictRows.get(r.id)).status !== 'rejected' &&
        !isEditorialReject(tags) &&
        !showsPeople(r.curator_tags, tags)
      );
    })
    .sort((a, b) => (b.ai_score ?? 0) - (a.ai_score ?? 0));
  if (usable.length < 12) {
    return {
      error: 'too_few_photos',
      message: `${usable.length} usable tagged photo(s) of ${city.name} — a film needs a dozen at least. Fetch more (pnpm city:photos <slug> topup) and tag them.`,
    };
  }
  // Every place gets a say before any place gets a third photo.
  const perPlace = new Map<string, number>();
  const offered = [
    ...usable.filter((r) => {
      const n = perPlace.get(r.poi_id) ?? 0;
      perPlace.set(r.poi_id, n + 1);
      return n < 2;
    }),
    ...usable,
  ]
    .filter((r, i, all) => all.findIndex((x) => x.id === r.id) === i)
    .slice(0, MAX_PHOTOS_OFFERED);
  const short = (id: string) => id.slice(0, 8);
  const byShort = new Map(offered.map((r) => [short(r.id), r]));
  const placeOf = (r: PhotoRow) => placeById.get(r.poi_id)?.pois?.display_name ?? city.name;

  const filmPhotos: FilmPhoto[] = rows.map((r) => ({
    id: r.id,
    poiId: r.poi_id,
    poiName: placeOf(r),
    bucket: placeById.get(r.poi_id)?.intent_bucket ?? 'other',
    width: r.width_px,
    height: r.height_px,
    seedanceReady: false,
  }));

  let problems: string[] = [];
  let last: string | null = null;
  let attempts = 0;
  for (; attempts < ATTEMPTS; attempts++) {
    const asked = await askJson(
      scriptPrompt({
        city: city.name,
        state: city.state,
        facts: fundamentals.data,
        signature: saved?.signature ?? null,
        photos: offered.map((r) => ({
          id: short(r.id),
          place: placeOf(r),
          kind: placeById.get(r.poi_id)?.intent_bucket ?? 'other',
          shows: (tagsOf(r).description ?? '').slice(0, 120),
        })),
        problems,
        last,
      }),
      { maxOutputTokens: 6000, temperature: 0.7 },
    );
    if (!asked.ok) {
      problems = [asked.error];
      continue;
    }
    const draft = asked.value as { signature?: string; lines?: DraftLine[] };
    const lines = draft.lines ?? [];
    last = JSON.stringify(draft);
    problems = [];

    // Photos: known, usable, once each. The place label is the photo's own
    // place — never the writer's — and left off when the place is the city.
    const used = new Set<string>();
    for (const [i, line] of lines.entries()) {
      for (const shot of line.shots ?? []) {
        const row = byShort.get(shot.photo ?? '');
        if (!row) problems.push(`line ${i + 1}: photo ${shot.photo} is not in PHOTOS`);
        else if (used.has(row.id))
          problems.push(`line ${i + 1}: photo ${shot.photo} is used twice`);
        else used.add(row.id);
      }
    }
    problems.push(...unknownFigures(lines, fundamentals.data));

    const film = {
      lines: lines.map((line) => ({
        say: line.say,
        chapter: line.chapter,
        shots: (line.shots ?? []).map((shot) => {
          const row = byShort.get(shot.photo ?? '');
          const place = row ? placeOf(row) : '';
          return {
            photo: shot.photo,
            ...(place && place !== city.name ? { label: place.slice(0, 40) } : {}),
            ...(typeof shot.weight === 'number' ? { weight: shot.weight } : {}),
            ...(shot.callout ? { callout: shot.callout } : {}),
          };
        }),
      })),
      ...(draft.signature ? { signature: draft.signature.slice(0, 14) } : {}),
    };
    const profile = cityProfileSchema.safeParse({ ...fundamentals.data, film });
    if (!profile.success) {
      problems.push(
        ...profile.error.issues
          .slice(0, 12)
          .map((issue) => `${issue.path.slice(1).join('.')}: ${issue.message}`),
      );
      continue;
    }
    const cut = buildCityFilm({ profile: profile.data, photos: filmPhotos });
    problems.push(...cut.problems);
    if (problems.length > 0) continue;

    // A reader that cannot search checks the lines against the facts.
    const audit = await askJson(
      `FACTS about ${city.name}:\n${JSON.stringify(fundamentals.data)}\n\nPHOTOS the lines are spoken over (what each shows):\n${[
        ...used,
      ]
        .map((id) => rows.find((r) => r.id === id))
        .map((r) => (r ? `${placeOf(r)}: ${tagsOf(r).description ?? ''}` : ''))
        .join(
          '\n',
        )}\n\nLINES:\n${profile.data.film.lines.map((l, i) => `${i + 1}. ${l.say}`).join('\n')}\n\nList every claim in LINES that neither FACTS nor a photo's description supports. Rounding a figure in words is fine. Return ONLY JSON: {"unsupported":[{"line":1,"claim":"…"}]} — an empty list when every claim is supported.`,
      { maxOutputTokens: 1500, temperature: 0 },
    );
    const unsupported = audit.ok
      ? (((audit.value as { unsupported?: Array<{ line?: number; claim?: string }> }).unsupported ??
          []) as Array<{ line?: number; claim?: string }>)
      : [];
    if (unsupported.length > 0) {
      problems = unsupported.map(
        (u) => `line ${u.line}: "${u.claim}" is not in the facts — cut it`,
      );
      continue;
    }

    if (opts.dry) {
      return {
        ok: true,
        dry: true,
        attempts: attempts + 1,
        seconds: Math.round(cut.seconds),
        warnings: cut.warnings,
        film: profile.data.film,
      };
    }
    await writeProfile(sb, run.entity_id, profile.data);
    const result = {
      lines: profile.data.film.lines.length,
      seconds: Math.round(cut.seconds),
      attempts: attempts + 1,
      warnings: cut.warnings,
    };
    await saveStep(sb, run, 'script', result);
    return { ok: true, ...result };
  }
  if (!opts.dry) await saveStep(sb, run, 'script', { error: 'script_refused', problems, attempts });
  return {
    error: 'script_refused',
    message: `after ${attempts} drafts the script still breaks the film's rules:\n  ${problems.join('\n  ')}`,
  };
}

async function writeProfile(sb: TourDb, cityId: string, profile: CityProfile) {
  await mustWrite(
    "store the city's profile",
    sb
      .from('cities')
      .update({ profile: asJson(profile), description: profile.summary.slice(0, 600) })
      .eq('id', cityId),
  );
}
