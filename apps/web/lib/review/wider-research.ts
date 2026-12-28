/**
 * A city's or a metro area's research as /review opens it from its line in the
 * production table (phase1333; owner 2026-12-26: 「城市和都会区的项目不能点击
 * 不能看到prompt和对应的research结果 还有fact」): the prompt it was asked with,
 * what came back, and its facts. A community's is `research.ts`.
 *
 * The two answers have little in common — a city's is highlights and how the
 * city differs from its neighbours, an area's is parts, figures and places by
 * chapter — so each is read into the same thing, titled lists of lines, and the
 * page draws those. What a line says stays as research wrote it.
 */
import { parseAreaResearch, schoolFacts } from '@/lib/cities/area-research';
import { AREA_FILM_SECTIONS } from '@/lib/cities/chapters';
import { readFactsOf } from '@/lib/communities/facts-store';
import { runsTableOf, tourScopeOf } from '@/lib/poi/tour-steps/scope';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { z } from 'zod';
import { type BoardFacts, widerFacts } from './facts';
import type { Level } from './queue-view';

export type WiderLevel = Exclude<Level, 'community'>;

export interface ResearchLine {
  name: string;
  after?: string;
  says: string;
  source?: string;
}

export type SectionKey =
  | 'story'
  | 'apart'
  | 'tradeoffs'
  | 'housing'
  | 'places'
  | 'known'
  | 'schools'
  | 'compared'
  | 'skipped'
  | 'parts'
  | 'figures';

export interface ResearchSection {
  key: SectionKey;
  lines: ResearchLine[];
  /** Drawn shut: what the film is not made from. */
  shut?: true;
}

export interface WiderAnswer {
  angle: string;
  /** Its official site and, for a city, the visitors' one. */
  sites: string[];
  sections: ResearchSection[];
}

const words = z.string().catch('');
const many = z.array(words).catch([]);
const listOf = <T extends z.ZodTypeAny>(item: T) => z.array(item).catch([]);
/** A part of an answer; one that is missing reads as one with nothing in it. */
const part = <T extends z.ZodRawShape>(shape: T) =>
  z.preprocess((v) => (v && typeof v === 'object' ? v : {}), z.object(shape));

const point = z.object({
  title: words,
  fact: words,
  buyer_relevance: words,
  comparison_context: words,
  evidence: listOf(z.object({ url: words })),
});
const place = z.object({ name: words, bucket: words, why: words, source: words });

const cityAnswer = part({
  narrative_angle: words,
  community_site: words,
  visit_site: words,
  highlights: listOf(
    z.object({
      name: words,
      kind: words,
      fact: words,
      buyer_relevance: words,
      film_priority: words,
      url: words,
      source: words,
    }),
  ),
  // An answer from before cities had highlights (2026-11) named its places here alone.
  pois: listOf(place),
  known: listOf(z.object({ name: words, kind: words, highlight: words, url: words })),
  buckets_deliberately_skipped: listOf(z.object({ bucket: words, why: words })),
  context: part({
    storytelling: part({
      hook: part({ story: words, url: words }),
      spine: part({ name: words, why: words }),
      tone: words,
      opening: words,
    }),
    film_selection: part({ three_takeaways: many }),
    differentiators: listOf(point),
    tradeoffs: listOf(point),
    residential_character: part({
      summary: words,
      housing_types: many,
      development_periods: many,
      street_patterns: words,
      architectural_character: words,
    }),
    school_context: part({
      districts: many,
      public_high_schools_serving_city: listOf(z.object({ name: words, location_scope: words })),
    }),
    comparison_cities: listOf(z.object({ name: words, why_relevant: words })),
  }),
});

const areaAnswer = part({
  narrative_angle: words,
  community_site: words,
  area: part({
    // What a research since phase1407 says of a part beside its sentence.
    parts: listOf(
      z.object({ name: words, cities: many, known_for: words, homes: words, rail: words }),
    ),
    // Read by the research's own reading (`parseAreaResearch`): absent before phase1407.
    schools: z.unknown(),
    facts: listOf(
      z.object({ chapter: words, fact: words, figure: words, source: words, url: words }),
    ),
    places: listOf(
      z.object({ name: words, city: words, chapter: words, shows: words, url: words }),
    ),
  }),
});

const spaced = (s: string) => s.replace(/_/g, ' ');
const dotted = (...s: string[]) => s.filter(Boolean).join(' · ');
const told = (...s: string[]) => s.filter(Boolean).join(' ');
const CHAPTER = new Map<string, string>(AREA_FILM_SECTIONS.map((s) => [s.chapters[0], s.label]));
const chapter = (key: string) => CHAPTER.get(key) ?? key;

/** The lists that have anything in them; a line that says nothing is none. */
const filled = (sections: ResearchSection[]): ResearchSection[] =>
  sections
    .map((s) => ({ ...s, lines: s.lines.filter((l) => l.name && (l.says || l.after)) }))
    .filter((s) => s.lines.length > 0);

function cityOf(parsed: unknown): WiderAnswer {
  const a = cityAnswer.parse(parsed);
  const c = a.context;
  const { hook, spine, tone, opening } = c.storytelling;
  const homes = c.residential_character;
  return {
    angle: a.narrative_angle,
    sites: [a.community_site, a.visit_site].filter(Boolean),
    sections: filled([
      {
        key: 'story',
        lines: [
          { name: 'Hook', says: hook.story, source: hook.url },
          { name: 'Spine', after: spine.name, says: spine.why },
          { name: 'Opening', says: opening },
          { name: 'Tone', says: tone },
          ...c.film_selection.three_takeaways.map((t) => ({ name: 'Takeaway', says: t })),
        ],
      },
      {
        key: 'apart',
        lines: c.differentiators.map((d) => ({
          name: d.title,
          says: told(d.fact, d.comparison_context, d.buyer_relevance),
          source: d.evidence[0]?.url,
        })),
      },
      {
        key: 'tradeoffs',
        lines: c.tradeoffs.map((t) => ({
          name: t.fact,
          says: t.buyer_relevance,
          source: t.evidence[0]?.url,
        })),
      },
      {
        key: 'housing',
        lines: [
          { name: 'Summary', says: homes.summary },
          { name: 'Housing types', says: homes.housing_types.join('; ') },
          { name: 'Built', says: homes.development_periods.join('; ') },
          { name: 'Streets', says: homes.street_patterns },
          { name: 'Architecture', says: homes.architectural_character },
        ],
      },
      {
        key: 'places',
        lines:
          a.highlights.length > 0
            ? a.highlights.map((h) => ({
                name: h.name,
                after: dotted(h.kind, h.film_priority),
                says: told(h.fact, h.buyer_relevance),
                source: h.url || h.source,
              }))
            : a.pois.map((p) => ({
                name: p.name,
                after: spaced(p.bucket),
                says: p.why,
                source: p.source,
              })),
      },
      {
        key: 'known',
        shut: true,
        lines: a.known.map((k) => ({
          name: k.name,
          after: k.kind,
          says: k.highlight,
          source: k.url || undefined,
        })),
      },
      {
        key: 'schools',
        shut: true,
        lines: [
          { name: 'Districts', says: c.school_context.districts.join('; ') },
          ...c.school_context.public_high_schools_serving_city.map((s) => ({
            name: s.name,
            says: spaced(s.location_scope),
          })),
        ],
      },
      {
        key: 'compared',
        shut: true,
        lines: c.comparison_cities.map((o) => ({ name: o.name, says: o.why_relevant })),
      },
      {
        key: 'skipped',
        shut: true,
        lines: a.buckets_deliberately_skipped.map((s) => ({
          name: spaced(s.bucket),
          says: s.why,
        })),
      },
    ]),
  };
}

function areaOf(parsed: unknown): WiderAnswer {
  const a = areaAnswer.parse(parsed);
  return {
    angle: a.narrative_angle,
    sites: [a.community_site].filter(Boolean),
    sections: filled([
      {
        key: 'parts',
        lines: a.area.parts.map((p) => ({
          name: p.name,
          after: dotted(p.cities.join(', '), p.homes),
          says: told(p.known_for, p.rail),
        })),
      },
      {
        key: 'figures',
        // The schools' figures stand among "Where to live", as a script is given them.
        lines: [
          ...a.area.facts,
          ...schoolFacts(parseAreaResearch({ schools: a.area.schools }).schools).map((f) => ({
            ...f,
            figure: f.figure ?? '',
            url: f.url ?? '',
          })),
        ].map((f) => ({
          name: f.fact,
          after: dotted(f.figure, chapter(f.chapter)),
          says: f.source,
          source: f.url || undefined,
        })),
      },
      {
        key: 'places',
        lines: a.area.places.map((p) => ({
          name: p.name,
          after: dotted(p.city, chapter(p.chapter)),
          says: p.shows,
          source: p.url || undefined,
        })),
      },
    ]),
  };
}

/** A stored answer as the page draws it; what is missing or misshapen in it is left out. PURE. */
export const widerAnswerOf = (level: WiderLevel, parsed: unknown): WiderAnswer =>
  level === 'city' ? cityOf(parsed) : areaOf(parsed);

export interface WiderResearch extends WiderAnswer {
  prompt: string;
  model: string | null;
  /** When it was answered. */
  since: string;
  facts: BoardFacts | null;
}

/** The prompt and the answer kept on this run, and the place's facts, less the ones a reviewer marked. */
export async function readWiderResearch(
  sb: TourDb,
  level: WiderLevel,
  placeId: string,
  runId: string,
): Promise<WiderResearch | null> {
  const asked = 'step_results->agent_research';
  const [{ data, error }, facts] = await Promise.all([
    sb
      .from(runsTableOf(tourScopeOf(level)))
      .select(
        `prompt:${asked}->>prompt, ran_at:${asked}->>ran_at, model:${asked}->agents->gemini_a->>model, parsed:${asked}->agents->gemini_a->parsed`,
      )
      .eq('id', runId)
      .maybeSingle(),
    readFactsOf(sb, level, placeId),
  ]);
  if (error) throw new Error(error.message);
  const run = data as unknown as {
    prompt: string | null;
    ran_at: string | null;
    model: string | null;
    parsed: unknown;
  } | null;
  if (!run) return null;
  return {
    ...widerAnswerOf(level, run.parsed),
    prompt: run.prompt ?? '',
    model: run.model,
    since: run.ran_at ?? '',
    facts: widerFacts(facts),
  };
}
