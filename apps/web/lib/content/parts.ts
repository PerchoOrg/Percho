/**
 * The parts a place's content is made of, and how each is made at each level
 * (phase1302): the one table of the whole pipeline.
 *
 * Owner 2026-12-25, after the audit of metro area, city, community and home
 * content: 「内容的调整和变动不能避免 但是要遵循最小改变原则 比如尽量模块化 保证对
 * 任何改动不用动全局 做到指哪打哪」, and 「给我一个整体管线逻辑的汇总表（如果好的话
 * 可以加到admin里做实时的监控）」. Improvements had gone in a step at a time and a
 * level at a time; nothing said which step makes what, by whom, at which
 * version. This is that table, in the order a place goes through it. /review's
 * production table draws it with live counts; `stamps.ts` reads from it which
 * versions a step's work stands on.
 *
 * A change to content names its PART, and a part has a LAYER — what a redo of
 * it touches. A redo never reaches a layer above its own (CLAUDE.md §11):
 *
 *   page      facts, figures, places around, translations: the page is
 *             written again; the film is not touched and nobody reviews.
 *   lines     what is said and how it sounds: the photographs and their order
 *             stay, the film is voiced and cut again.
 *   pictures  which photographs, in what order: a new board, and a person's
 *             pass.
 *   research  which places the film tells: the film is made again — for a new
 *             place, or one the owner names.
 *
 * A home is not a level here: nothing of a home is made by a model
 * (`refresh-fmls-listings.ts` brings homes in four times a day, the phone
 * plays their photographs, a weekly job counts them into figures).
 *
 * PURE data: no imports but the tracks' keys.
 */
import type { TrackKey } from './versions';

export const LEVELS = ['community', 'city', 'area'] as const;
export type Level = (typeof LEVELS)[number];

export const LAYERS = ['research', 'pictures', 'lines', 'page'] as const;
export type Layer = (typeof LAYERS)[number];

/**
 * Who does the work. `codex` is every job a model does with words; the photo
 * model reads photographs, the voice model speaks, and nothing else is a
 * model's. `gemini-text` marks a job with words still on the paid API: the
 * owner's rule (2026-12-25: 「codex 应该做除了照片，声音和渲染以外的需要ai帮助的所有
 * 工作」) is that there are none, and `codex-only.test.ts` lists the last.
 */
export type Maker =
  | 'codex'
  | 'photo-model'
  | 'voice-model'
  | 'gemini-text'
  | 'maps'
  | 'mac'
  | 'code'
  | 'person';

/**
 * How a part is started at a level: `queue` — a job takes the next place by
 * itself; `daily` — a scheduled job; `run` — inside a run of steps one command
 * starts; `pass` — by itself once a reviewer passes the board; `hand` — a
 * command of its own that someone has to remember.
 */
export type Start = 'queue' | 'daily' | 'run' | 'pass' | 'hand';

export interface PartAt {
  /** The steps of `pnpm tour` that make it (`run-community-tour.ts`). */
  steps: readonly string[];
  start: Start;
  /** What decides it there (`versions.ts`): every track of the part at this level. */
  tracks?: readonly TrackKey[];
  /**
   * Which of them the ending of a step stamps, where that is not all of them
   * (phase1310): a step named here stamps these and no others. A step not
   * named stamps none — the part's own code writes that stamp where the work
   * is done, because the step cannot tell what it did (a community's `plan`
   * writes a told script, lines over a cut that is kept, or no line at all;
   * `fingerprint` asks for scenes only where a place has photos enough).
   */
  stamps?: Readonly<Record<string, readonly TrackKey[]>>;
}

export interface Part {
  key: string;
  en: string;
  zh: string;
  makers: readonly Maker[];
  /** Null: not content of its own (choosing targets, the review, going on show). */
  layer: Layer | null;
  /** The part writes its own stamps, not the step it runs in (`stamps.ts`). */
  selfStamped?: true;
  /** Null: the level has no such part. */
  at: Record<Level, PartAt | null>;
}

export const PARTS: readonly Part[] = [
  {
    key: 'targets',
    en: 'Choosing what is next',
    zh: '选目标',
    makers: ['code'],
    layer: null,
    at: {
      // One list by what each place sells, counted again every day
      // (`com.percho.fmls-stats`, phase1304): the order is the list's.
      community: { steps: [], start: 'daily' },
      city: { steps: [], start: 'daily' },
      // The Census list of metro areas, seeded once (`pnpm area:seed`,
      // phase1303); which is filmed next is still a command.
      area: { steps: [], start: 'hand' },
    },
  },
  {
    key: 'research',
    en: 'Research: which places, what angle',
    zh: '调研：讲哪些地方、什么角度',
    makers: ['codex'],
    layer: 'research',
    at: {
      community: { steps: ['research'], start: 'queue', tracks: ['research'] },
      city: { steps: ['research'], start: 'run', tracks: ['city.research'] },
      area: { steps: ['research'], start: 'run', tracks: ['area.research'] },
    },
  },
  {
    key: 'facts',
    en: 'Facts: what is asked, checked and worded',
    zh: 'Facts：问什么、复查、白话',
    makers: ['codex'],
    layer: 'page',
    // A step of its own since phase1307: after `research` for a community and
    // a metro area, after `profile` for a city. The ask stamps itself
    // (`facts-ask.ts`), not the step: it asks a place once, so most of its
    // runs make nothing. Asking and wording are one track a level (phase1315).
    selfStamped: true,
    at: {
      community: { steps: ['facts'], start: 'queue', tracks: ['facts'] },
      city: { steps: ['facts'], start: 'run', tracks: ['city.facts'] },
      area: { steps: ['facts'], start: 'run', tracks: ['area.facts'] },
    },
  },
  {
    key: 'facts.sections',
    en: 'Facts: the section of the page each goes under',
    zh: 'Facts：每条放在页面的哪一段下面',
    makers: ['codex'],
    layer: 'page',
    // Asked as the facts are (`facts-ask.ts`, phase1530) and stamped there, so
    // the step's ending stamps nothing; `facts:sections` is for the places
    // whose facts were asked before it. A community's only: an area's facts
    // have their groups from the ask, a city's page has no sections.
    selfStamped: true,
    at: {
      community: { steps: ['facts'], start: 'queue', tracks: ['facts.section'] },
      city: null,
      area: null,
    },
  },
  {
    key: 'facts.tiers',
    en: 'Facts: the head each is drawn under — Perks, Good to know, Heads up',
    zh: 'Facts：每条放在哪一档（Perks / Good to know / Heads up）',
    makers: ['codex'],
    layer: 'page',
    // Asked as the facts are (`facts-ask.ts`, phase1564) and stamped there;
    // `facts:tiers` is for the places whose facts were asked before it.
    selfStamped: true,
    at: {
      community: { steps: ['facts'], start: 'queue', tracks: ['facts.tier'] },
      city: { steps: ['facts'], start: 'run', tracks: ['facts.tier'] },
      area: { steps: ['facts'], start: 'run', tracks: ['facts.tier'] },
    },
  },
  {
    key: 'work',
    en: 'Work: who lives by what, the jobs here, the largest employers',
    zh: 'Work：居民做哪几行、这里有多少工作、最大的雇主',
    makers: ['code', 'codex'],
    layer: 'page',
    // `pnpm city:work` / `pnpm area:work` (phase1551): the Census Bureau's and
    // the Bureau of Labor Statistics' figures read by code, and one Codex run
    // that copies the employers and the job centres out of the place's Facts.
    // No step of `pnpm tour` makes it, so the commands stamp it themselves.
    selfStamped: true,
    at: {
      community: null,
      city: { steps: [], start: 'hand', tracks: ['work.figures', 'work.employers'] },
      area: { steps: [], start: 'hand', tracks: ['work.figures'] },
    },
  },
  {
    key: 'profile',
    en: 'A city’s own figures: rankings, history, plans, schools; where to live in a metro area',
    zh: '城市底数：排名、历史、规划、学校；都会区的 Where to live',
    makers: ['codex', 'code'],
    layer: 'page',
    at: {
      community: null,
      city: { steps: ['profile'], start: 'run', tracks: ['city.profile'] },
      area: { steps: [], start: 'hand', tracks: ['area.parts'] },
    },
  },
  {
    key: 'resolve',
    en: 'Finding each place on the map',
    zh: '地图定位',
    makers: ['maps'],
    layer: 'pictures',
    at: {
      community: { steps: ['resolve'], start: 'run' },
      city: { steps: ['resolve'], start: 'run' },
      area: { steps: ['resolve'], start: 'run' },
    },
  },
  {
    key: 'photos',
    en: 'Photographs: Google, own sites, schools, listings',
    zh: '取照片：Google、官网、学校、房源图',
    makers: ['maps', 'code'],
    layer: 'pictures',
    at: {
      community: {
        steps: ['photos', 'ingest', 'listings', 'schools'],
        start: 'run',
      },
      city: {
        steps: ['photos', 'commons', 'ingest', 'listings'],
        start: 'run',
      },
      area: { steps: ['photos', 'listings'], start: 'run' },
    },
  },
  {
    key: 'tag',
    en: 'Reading each photograph as it comes in',
    zh: '入库读图',
    makers: ['photo-model'],
    layer: 'pictures',
    at: {
      community: { steps: ['tag'], start: 'run', tracks: ['tag'] },
      city: { steps: ['tag'], start: 'run', tracks: ['tag'] },
      area: { steps: ['tag'], start: 'run', tracks: ['tag'] },
    },
  },
  {
    key: 'views',
    en: 'A second short reading: where a photograph was taken from and what it is of',
    zh: '读图补充：从哪拍、什么光、拍的是什么',
    makers: ['photo-model'],
    layer: 'pictures',
    // Read where it is needed, of the photographs a city's writer is offered
    // and of those that would play as a new community film's own, and kept on
    // the photograph: the read stamps itself (`city-script.ts`, `plan.ts`).
    selfStamped: true,
    at: {
      community: { steps: ['plan'], start: 'queue', tracks: ['tag.elsewhere'], stamps: {} },
      city: { steps: ['script'], start: 'run', tracks: ['tag.view'], stamps: {} },
      area: null,
    },
  },
  {
    key: 'shots',
    en: 'More pictures searched for; one scene kept once',
    zh: '补图搜索、同景归并',
    makers: ['codex', 'maps'],
    layer: 'pictures',
    at: {
      community: null,
      city: {
        steps: ['shots', 'fingerprint'],
        start: 'run',
        tracks: ['city.shots', 'scenes'],
        // The scenes are asked only of a place with three photos or more: stamped where they are.
        stamps: { shots: ['city.shots'] },
      },
      area: {
        steps: ['fingerprint'],
        start: 'run',
        tracks: ['scenes'],
        stamps: {},
      },
    },
  },
  {
    key: 'around',
    en: 'Places around, each with a sentence',
    zh: '周边地方和一句话说明',
    makers: ['maps', 'codex'],
    layer: 'page',
    at: {
      community: { steps: ['around'], start: 'run', tracks: ['around.notes'] },
      city: {
        steps: ['page'],
        start: 'pass',
        tracks: ['around.notes', 'city.known'],
      },
      area: null,
    },
  },
  {
    key: 'plan',
    en: 'The board: which pictures, in what order',
    zh: '编排：选图、顺序',
    makers: ['code', 'codex', 'photo-model'],
    layer: 'pictures',
    at: {
      community: {
        steps: ['plan'],
        start: 'queue',
        tracks: ['plan.rules', 'pictures.pick', 'curate'],
        // The choice is stamped where it is asked: a send-back's plan asks for none.
        stamps: { plan: ['plan.rules', 'curate'] },
      },
      city: {
        steps: ['plan'],
        start: 'run',
        tracks: ['city.film.rules', 'curate'],
      },
      area: {
        steps: ['plan'],
        start: 'run',
        tracks: ['area.film.rules', 'curate'],
      },
    },
  },
  {
    key: 'lines',
    en: 'The lines: narration and cards',
    zh: '写词：旁白、字卡',
    makers: ['codex'],
    layer: 'lines',
    at: {
      // Stamped where each is written (`plan.ts`, `retell.ts`, `opening-where.ts`, `place-facts.ts`,
      // `trim-film-shops.ts`), not by the step: a `plan` that keeps its lines
      // writes none, and a told film's lines are not a narrated film's.
      community: {
        steps: ['plan', 'retell', 'where'],
        start: 'queue',
        tracks: ['place.facts', 'lines.narration', 'lines.retell', 'lines.where', 'lines.without'],
        stamps: {},
      },
      // `story` is by name only: a film's direction, out of the run of steps since phase896.
      city: {
        steps: ['story', 'script', 'cards', 'section'],
        start: 'run',
        tracks: ['city.story', 'city.script', 'city.cards', 'city.section'],
        stamps: {
          story: ['city.story'],
          script: ['city.script'],
          cards: ['city.cards'],
          section: ['city.section'],
        },
      },
      area: { steps: ['script'], start: 'run', tracks: ['area.script'] },
    },
  },
  {
    key: 'review',
    en: 'The board is reviewed',
    zh: '审 board',
    makers: ['person'],
    layer: null,
    at: {
      community: { steps: [], start: 'hand' },
      city: { steps: [], start: 'hand' },
      area: { steps: [], start: 'hand' },
    },
  },
  {
    key: 'clips',
    en: 'Each photograph made a shot',
    zh: '片段：照片做成镜头',
    makers: ['mac'],
    layer: 'pictures',
    at: {
      community: { steps: ['generate'], start: 'pass' },
      city: { steps: ['generate'], start: 'pass' },
      area: { steps: ['generate'], start: 'pass' },
    },
  },
  {
    key: 'page',
    en: 'The page’s figures, links and cover',
    zh: '页面数据：价格、学校、安全、通勤、链接、封面',
    makers: ['code', 'codex'],
    layer: 'page',
    at: {
      // `page` alone writes the page again from what is kept (phase1306). The
      // pages a place links out to are looked up where the code's tables have
      // none (phase1499), once a city and once a county, and stamped there: a
      // city's before anything else is made (`profile`), a community's as its
      // page is written.
      community: {
        steps: ['explore', 'page'],
        start: 'pass',
        tracks: ['place.links'],
        stamps: {},
      },
      city: {
        steps: ['profile', 'page'],
        start: 'pass',
        tracks: ['place.links'],
        stamps: {},
      },
      area: null,
    },
  },
  {
    key: 'cut',
    en: 'Voice, music and the cut',
    zh: '配音、音乐、合成',
    makers: ['voice-model', 'mac'],
    layer: 'lines',
    at: {
      community: { steps: ['assemble'], start: 'pass' },
      city: { steps: ['assemble'], start: 'pass' },
      area: { steps: ['assemble'], start: 'pass' },
    },
  },
  {
    key: 'translation',
    en: 'The four other languages',
    zh: '翻译四种语言',
    makers: ['codex'],
    // It follows whatever was written again: a film's subtitles, a page's lines.
    layer: null,
    selfStamped: true,
    at: {
      community: {
        steps: ['assemble', 'explore', 'around'],
        start: 'pass',
        tracks: ['translation'],
      },
      city: {
        steps: ['assemble', 'facts', 'page'],
        start: 'pass',
        tracks: ['translation'],
      },
      area: { steps: ['assemble', 'facts'], start: 'pass', tracks: ['translation'] },
    },
  },
  {
    key: 'show',
    en: 'On show',
    zh: '上线',
    makers: ['code'],
    layer: null,
    at: {
      community: { steps: [], start: 'pass' },
      city: { steps: [], start: 'pass' },
      // An area's film is cut off air; it is put on show by hand (phase1461:
      // `pnpm area:figures <slug>`, then `pnpm film:review live <slug> --area`)
      // — the render does not ask for it (`mac-report.ts`).
      // `pnpm area:costs` (phase1553) keeps the taxes and the insurance the
      // side-by-side of two areas reads; an area is on show without them.
      area: { steps: [], start: 'hand' },
    },
  },
];

/** The tracks a finished step's work stands on at a level, each once. PURE. */
export function tracksOfStep(level: Level, step: string): TrackKey[] {
  const out = new Set<TrackKey>();
  for (const part of PARTS) {
    if (part.selfStamped) continue;
    const at = part.at[level];
    if (!at?.steps.includes(step)) continue;
    for (const t of at.stamps ? (at.stamps[step] ?? []) : (at.tracks ?? [])) out.add(t);
  }
  return [...out];
}
