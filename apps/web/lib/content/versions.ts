/**
 * The versions of everything that decides a part of a place's content
 * (phase1302): each prompt a step asks with, and each set of rules a step
 * plans by.
 *
 * Owner 2026-12-25, of the audit: 「版本管理只看到research 没有facts和其他的需要
 * 控制的步骤」. Until then only a community's research had versions
 * (`lib/ai/research-versions.ts`, phase1297). Here every such thing is a
 * TRACK: a list of numbered versions, each with the moment it began and what
 * it changed, in the two languages /review speaks.
 *
 * Two kinds:
 *   · a PROMPT track is held to its prompt by `versions.test.ts`: the newest
 *     version's `key` must be the key of the prompt as it is asked today.
 *     Change what a prompt asks and that test fails until the wording has a
 *     row here — the next number, the moment, what changed.
 *   · a RULES track has no text to hold it to. The phase that changes what a
 *     film or a page comes out as adds its row by hand (CLAUDE.md §11).
 *
 * A step writes the version it made a part with to `content_stamps`
 * (`stamps.ts`); what was made before this file existed is given one by the
 * moment it was made (`versionAt`), 0 when that is before a track's first.
 *
 * A prompt asked by a step and not listed here yet is named in
 * `versions.test.ts` (`NOT_YET`): that list only gets shorter.
 */
import { RESEARCH_VERSIONS } from '@/lib/ai/research-versions';

export interface Version {
  v: number;
  /** The key of its prompt (`wordingKey`, versions.test.ts). A prompt track's newest has one; older ones where it is known. */
  key?: string;
  /** When it began, UTC: a day, or a day and a time when two fell on one day. */
  since: string;
  /** What changed from the one before, as /review says it. */
  en: string;
  zh: string;
  /**
   * The part comes out the same for a place made with the version before: the
   * change moved something elsewhere, or tightened a rule that is also held
   * where the part is read. No place is behind for it (`redoFrom`).
   */
  noRedo?: true;
}

export interface Track {
  kind: 'prompt' | 'rules';
  /** What it is a version of, as /review names it. */
  en: string;
  zh: string;
  versions: readonly Version[];
}

export const TRACKS = {
  // ── a community ───────────────────────────────────────────────────────────
  research: {
    kind: 'prompt',
    en: 'Research: the places a community’s film tells',
    zh: '调研：片子里讲哪些地方',
    // Kept where phase1297 put them: /review reads a version off a run's stored prompt.
    versions: RESEARCH_VERSIONS,
  },
  'facts.ask': {
    kind: 'prompt',
    en: 'Facts: how they are asked for',
    zh: 'Facts：怎么问',
    versions: [
      {
        v: 1,
        since: '2026-12-23',
        en: 'Asked inside the research: up to 3 a side, each with its source.',
        zh: '夹在调研里问：每边最多 3 条，都带来源。',
      },
      {
        v: 2,
        since: '2026-12-25T09:54',
        en: 'By the agreed list of seven things to look for, up to 5 a side; still inside the research.',
        zh: '按约定的七项清单逐项找，每边最多 5 条；仍夹在调研里。',
      },
      {
        v: 3,
        key: '3b4b371',
        since: '2026-12-25T18:07',
        en: 'An ask of its own, out of the research; the same list.',
        zh: '单独问一次，不再夹在调研里；清单不变。',
      },
    ],
  },
  'facts.words': {
    kind: 'prompt',
    en: 'Facts: how they are put in plain words',
    zh: 'Facts：白话改写',
    versions: [
      {
        v: 1,
        since: '2026-12-25T08:10',
        en: 'In everyday words; a fact judged unimportant was dropped.',
        zh: '改成大白话；被判为不重要的直接丢掉。',
      },
      {
        v: 2,
        since: '2026-12-25T09:54',
        en: 'The agreed standard: left out for two reasons only (true of nearly every neighbourhood, means nothing to someone living there).',
        zh: '约定的标准：只有两种情况不放（几乎每个小区都这样、对住户没意义）。',
      },
      {
        v: 3,
        key: 'fd1d800',
        since: '2026-12-25T17:45',
        en: 'Nothing is dropped: every fact is worded and kept, the two reasons are marks.',
        zh: '什么都不丢：每条都改写并保存，两种情况只做标记。',
        // What a page prints is the same: the facts off it are now kept beside it.
        noRedo: true,
      },
    ],
  },
  'around.notes': {
    kind: 'prompt',
    en: 'Places around: the one sentence under each',
    zh: '周边地方：每个地方的一句话',
    versions: [
      {
        v: 1,
        since: '2026-12-05',
        en: 'One sentence a resident would say: what it is and what you use it for.',
        zh: '住户会说的一句话：是什么、拿来做什么。',
      },
      {
        v: 2,
        since: '2026-12-06',
        en: 'A city’s own places are written the same way.',
        zh: '城市自己的地方也这样写。',
        noRedo: true,
      },
      {
        v: 3,
        key: 'd2eacad',
        since: '2026-12-24T06:56',
        en: 'A school’s sentence never says whose school it is.',
        zh: '学校那句不说归谁上。',
        // Older sentences are cleaned where they are read (`school-note.ts`, phase1226).
        noRedo: true,
      },
    ],
  },
  'plan.rules': {
    kind: 'rules',
    en: 'A community’s board: which pictures, in what order',
    zh: 'Community 的编排：选哪些图、什么顺序',
    versions: [
      {
        v: 1,
        since: '2026-08-19',
        en: 'The first films: acts in a fixed order, a line over each group of shots.',
        zh: '最早的片子：固定的几幕，每组镜头配一句。',
      },
      {
        v: 2,
        since: '2026-12-22',
        en: 'Told films: the lines are written first and the pictures laid under them.',
        zh: '讲述式：先写词，再把图铺在词下面。',
      },
      {
        v: 3,
        since: '2026-12-24T16:10',
        en: 'A film of pictures: a told film shows many more of them.',
        zh: '以图为主：讲述式的片子放更多图。',
      },
      {
        v: 4,
        since: '2026-12-24T17:52',
        en: 'Three pictures of a place at most, one every three or four seconds, ninety seconds the only limit on length.',
        zh: '每个地方最多 3 张，三四秒一张，长度只有 90 秒这一个上限。',
      },
      {
        v: 5,
        since: '2026-12-24T22:54',
        en: 'No count of places and none of street pictures: the time is the only limit.',
        zh: '不再限制地方数量和街景数量：只看时长。',
      },
    ],
  },

  // ── every level ───────────────────────────────────────────────────────────
  tag: {
    kind: 'prompt',
    en: 'Photo reading as a photo comes in: usable or not, how good, where its subject is',
    zh: '入库读图：能不能用、多好、主体在哪',
    versions: [
      {
        v: 1,
        key: '88eb863',
        since: '2026-12-25T04:28',
        en: 'As asked when versions began: a picture worth showing, the subject’s box, map pins, words stamped on, upright.',
        zh: '开始记版本时的问法：值不值得放、主体框、地图图钉、后加的文字、是否正放。',
      },
    ],
  },
  curate: {
    kind: 'prompt',
    en: 'Photo reading as a photo reaches a film: opener or closer, people, signs, pairs',
    zh: '入片读图：适合开场还是收尾、有没有人、招牌、远近配对',
    // The numbers are `CURATOR_VERSION`'s (curator.ts): a photo's reading is kept under it.
    versions: [
      { v: 1, since: '2026-08-17', en: 'The first curator.', zh: '第一版。' },
      {
        v: 2,
        since: '2026-08-17',
        en: 'A school’s or a park’s name on a sign counts as a readable sign; nature and open space told apart.',
        zh: '学校、公园的名牌也算可读招牌；分清自然景和空地。',
      },
      {
        v: 3,
        key: '7917363',
        since: '2026-08-17',
        en: 'Words stamped onto a photo (a camera’s mark, a date) are found.',
        zh: '找出后加在照片上的字（相机水印、日期）。',
      },
      {
        v: 4,
        key: '4fba7fc',
        since: '2026-12-25T21:50',
        en: 'No line of narration is asked for with the reading: nothing spoke it. Readings kept under 3 stand.',
        zh: '读图时不再顺手写一句旁白（没人用）。第 3 版的读图结果继续有效。',
        noRedo: true,
      },
    ],
  },

  // ── a city ────────────────────────────────────────────────────────────────
  'city.research': {
    kind: 'prompt',
    en: 'Research: a city’s highlights and how its film is told',
    zh: '城市调研：亮点和片子怎么讲',
    versions: [
      {
        v: 1,
        since: '2026-12-10T19:20',
        en: 'One question for the whole city: its highlights, each with what the camera should show.',
        zh: '整座城市一个问题：亮点，每个亮点镜头该拍什么。',
      },
      // The same wording was Carbon's until 2026-12-25 and is the Codex plan's
      // since (phase1300): the model is on the stamp, not a version of the ask.
      {
        v: 2,
        key: '0e90c18',
        since: '2026-12-11T01:41',
        en: 'It sets the telling too: the hook, the spine, the tone and an opening no other city’s film has.',
        zh: '同时定下片子怎么讲：钩子、主线、语气，以及和别的城市不重样的开场。',
      },
    ],
  },
  'city.known': {
    kind: 'prompt',
    en: 'A city’s places people know it for, on its page',
    zh: '城市页面：大家都知道的地方',
    versions: [
      {
        v: 1,
        key: '5d7c263',
        since: '2026-12-10',
        en: 'As asked when versions began: the places inside the city someone living there would name.',
        zh: '开始记版本时的问法：城里住户会说出名字的地方。',
      },
    ],
  },
  'city.facts.ask': {
    kind: 'prompt',
    en: 'A city’s facts: how they are asked for',
    zh: '城市 Facts：怎么问',
    versions: [
      {
        v: 1,
        key: 'a49266d',
        since: '2026-12-25T22:08',
        en: 'An ask of its own after the city’s figures: eight things to look for that the next city over does not have, five a side; told what the page prints already.',
        zh: '在城市底数之后单独问：按八项清单找「隔壁城市没有的」，每边最多 5 条；告诉它页面上已有什么，不重复。',
      },
    ],
  },
  'city.facts.words': {
    kind: 'prompt',
    en: 'A city’s facts: how they are put in plain words',
    zh: '城市 Facts：白话改写',
    versions: [
      {
        v: 1,
        key: '4715de5',
        since: '2026-12-25T22:08',
        en: 'The community’s two runs, with a city’s examples; left out when true of nearly every city near it.',
        zh: '沿用 community 的两轮改写，换成城市的例子；「附近每个城市都这样」的不放。',
      },
    ],
  },
  'city.film.rules': {
    kind: 'rules',
    en: 'A city’s film: its script and its board',
    zh: '城市片：写稿和编排',
    versions: [
      {
        v: 1,
        since: '2026-12-11',
        en: 'One draft written from the photographs there are; no checks after it.',
        zh: '按现有照片一稿写成，写完不再检查。',
      },
      {
        v: 2,
        since: '2026-12-13',
        en: 'The first wave’s rules: no signs or drawings, homes under the Homes lines, an opening on a view of the city.',
        zh: '第一波的规则：不放招牌和图纸，讲房子配房子的图，开场用城市全景。',
      },
      {
        v: 3,
        since: '2026-12-25T18:53',
        en: 'The community films’ picture rule: three of a place, a picture every nine words or so, no count of lines.',
        zh: '用 community 的图片规则：每处最多 3 张，约 9 个词一张图，不限句数。',
      },
      {
        v: 4,
        since: '2026-12-25T19:55',
        en: 'Chapter orders differ again; a line with no photo gets a view of the town; no opening on a school or a hospital.',
        zh: '各城章节顺序重新错开；没图的句子配城市全景；不用学校、医院开场。',
      },
    ],
  },

  // ── a metro area ──────────────────────────────────────────────────────────
  'area.research': {
    kind: 'prompt',
    en: 'Research: a metro area, chapter by chapter',
    zh: '都会区调研：按章节问',
    versions: [
      {
        v: 1,
        since: '2026-12-24',
        en: 'Five chapters a family moving there asks about: where to live, budget, commute, costs, life.',
        zh: '搬来的一家人关心的五章：住哪、预算、通勤、花费、生活。',
      },
      {
        v: 2,
        key: 'af54977',
        since: '2026-12-25T01:55',
        en: 'Places that show life (a main street, a market, a waterfront), 46 to 54 of them; never a list of highways.',
        zh: '找能拍出生活的地方（主街、市集、水岸），46–54 个；不再罗列高速。',
      },
    ],
  },
  'area.facts.ask': {
    kind: 'prompt',
    en: 'A metro area’s facts: how they are asked for',
    zh: '都会区 Facts：怎么问',
    versions: [
      {
        v: 1,
        key: 'b05f8b6',
        since: '2026-12-25T22:08',
        en: 'An ask of its own after the research: nine things a family from another state learns in its first year, five a side.',
        zh: '在调研之后单独问：外州搬来的一家人第一年才知道的九类事，每边最多 5 条。',
      },
    ],
  },
  'area.facts.words': {
    kind: 'prompt',
    en: 'A metro area’s facts: how they are put in plain words',
    zh: '都会区 Facts：白话改写',
    versions: [
      {
        v: 1,
        key: '67a7c4a',
        since: '2026-12-25T22:08',
        en: 'The community’s two runs, with an area’s examples; left out when true of nearly every large metro area.',
        zh: '沿用 community 的两轮改写，换成都会区的例子；「几乎每个大都会区都这样」的不放。',
      },
    ],
  },
  'area.film.rules': {
    kind: 'rules',
    en: 'A metro area’s film: its script and its board',
    zh: '都会区片：写稿和编排',
    versions: [
      {
        v: 1,
        since: '2026-12-24',
        en: 'Five chapters by the city film’s pipeline.',
        zh: '五章，沿用城市片的管线。',
      },
      {
        v: 2,
        since: '2026-12-25T01:58',
        en: 'The places of its cities’ films are lent to it; good pictures only; thirteen lines.',
        zh: '借用各城市片里的地方；只用好图；13 句。',
      },
      {
        v: 3,
        since: '2026-12-25T04:32',
        en: 'Unhurried: each picture held 3.3 s or more, every figure said gets its card, no sideways photo.',
        zh: '放慢：每张图至少 3.3 秒，说到的数字都有字卡，不用横倒的照片。',
      },
    ],
  },
} as const satisfies Record<string, Track>;

export type TrackKey = keyof typeof TRACKS;
export const TRACK_KEYS = Object.keys(TRACKS) as TrackKey[];

/** A track's versions, oldest first. PURE. */
export const versionsOf = (track: TrackKey): readonly Version[] => TRACKS[track].versions;

const moment = (since: string) => (since.length === 10 ? `${since}T00:00` : since);

/**
 * The oldest version a place may stand on without being behind: the newest
 * one that changed what the part comes out as. Everything after it is marked
 * `noRedo`. PURE.
 */
export function redoFrom(track: TrackKey): number {
  const versions = versionsOf(track);
  for (let i = versions.length - 1; i >= 0; i--)
    if (!versions[i]?.noRedo) return versions[i]?.v ?? 0;
  return versions[0]?.v ?? 0;
}

/** The version a track stands at today. PURE. */
export function currentVersion(track: TrackKey): number {
  return versionsOf(track).at(-1)?.v ?? 0;
}

/**
 * The version a track stood at when something was made: the newest that had
 * begun by then, 0 before its first. For what was made before stamps were
 * kept. PURE.
 */
export function versionAt(track: TrackKey, madeAt: string): number {
  const at = madeAt.slice(0, 16);
  let v = 0;
  for (const ver of versionsOf(track)) if (moment(ver.since) <= at) v = ver.v;
  return v;
}
