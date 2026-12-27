/**
 * The versions of the prompt a community is researched with
 * (`buildResearchPrompt`), and which one a stored prompt is (phase1297).
 *
 * Owner 2026-12-25, of /review: 「要显示每个research用的prompt和对应的结果 最好
 * 有个version标记 这样好track」. A run keeps the prompt it was asked with, so its
 * version is read off that text: nothing is written beside it that could say
 * otherwise, and what was researched before this has one too.
 *
 * A VERSION is a wording that makes the research come out otherwise. Owner
 * 2026-12-26, of five rows that only changed how the facts were asked inside
 * this prompt: 「这些都是关于facts的 不是关于research本身 对research来讲是同一个
 * 版本？」 — it is. A wording that asks the same of the film's places is kept
 * under the version it belongs to (`same`), so a stored prompt can still be
 * told, and is no number of its own (phase1315). What those five changed is in
 * the facts' own history (`content/versions.ts`, `facts`).
 *
 * Change what the prompt asks and its test fails until the new wording has a
 * row here: the next number where the research comes out otherwise, a `same`
 * entry where it does not. Line breaks and capitals are neither.
 */
import { createHash } from 'node:crypto';

/** A wording that asks the same of the part as the version it is kept under. */
export interface ResearchWording {
  /** `promptKey` of its wording. */
  key: string;
  since: string;
  en: string;
  zh: string;
}

export interface ResearchVersion {
  v: number;
  /** `promptKey` of its wording. */
  key: string;
  /** The day it was first asked with, UTC. */
  since: string;
  /** What changed from the one before, as /review says it. */
  en: string;
  zh: string;
  /** Later wordings of it, oldest first: the research they ask for is the same. */
  same?: readonly ResearchWording[];
}

export const RESEARCH_VERSIONS: readonly ResearchVersion[] = [
  {
    v: 1,
    key: 'a7fa3c8',
    since: '2026-08-19',
    en: 'The first in this form: the community’s own site, then 12 to 15 places nearby.',
    zh: '这种写法的第一版：先读社区自己的网站，再找附近 12–15 个地方。',
  },
  {
    v: 2,
    key: '770b290',
    since: '2026-08-19',
    en: 'Places with nothing to look at are skipped: waste sites, car washes, bank branches.',
    zh: '没什么可看的地方不要：垃圾站、洗车店、银行网点。',
  },
  {
    v: 3,
    key: 'cd50429',
    since: '2026-08-20',
    en: 'Elementary, middle and high school each asked for by name.',
    zh: '小学、初中、高中分别问出名字。',
  },
  {
    v: 4,
    key: 'd4a222b',
    since: '2026-08-20',
    en: 'The address of the community’s own site is kept.',
    zh: '记下社区自己网站的网址。',
  },
  {
    v: 5,
    key: '39da431',
    since: '2026-12-04',
    en: 'Up to 25 more places around, for the community’s page.',
    zh: '另外再找最多 25 个周边地方，放在社区页上。',
  },
  {
    v: 6,
    key: '3cf4a8d',
    since: '2026-12-12',
    en: 'A full sentence for each of the places around: what it is and what you use it for.',
    zh: '周边每个地方写一整句：是什么、拿来做什么。',
  },
  {
    v: 7,
    key: 'c5832bf',
    since: '2026-12-22',
    en: 'No chains in the film; the three schools however far they are.',
    zh: '片子里不放连锁店；三所学校再远也要列。',
    same: [
      {
        key: 'f32d3e8',
        since: '2026-12-23',
        en: 'The facts began to be asked for inside this prompt (their history: Facts).',
        zh: '开始在这段 prompt 里顺带问 facts（历史见 Facts）。',
      },
      {
        key: '4b29ff1',
        since: '2026-12-23',
        en: 'A fact never calls a school “zoned” or “assigned”.',
        zh: 'facts 里不说学校是「划片」或「指定」的。',
      },
      {
        key: 'b5c0685',
        since: '2026-12-24',
        en: 'A school’s line says what it is and how near, never whom it serves; older lines are cleaned where they are read.',
        zh: '学校那句只说是什么学校、有多近，不说归谁上；旧的句子在读取时清理。',
      },
      {
        key: '3e7fde3',
        since: '2026-12-25',
        en: 'The facts asked by a list, up to 5 a side; the age rule of a 55+ community.',
        zh: 'facts 按清单逐项找，每边最多 5 条；55+ 社区的年龄规定。',
      },
      {
        key: 'b15abc4',
        since: '2026-12-25',
        en: 'The facts are no longer asked for here: they are an ask of their own.',
        zh: '这里不再问 facts，改成单独问一次。',
      },
      {
        key: 'fd9a7ee',
        since: '2026-12-27',
        en: 'The age rule of a 55+ community is no longer asked for here: it is one of the facts.',
        zh: '55+ 社区的年龄规定不再在这里问，改到 facts 里。',
      },
    ],
  },
  {
    v: 8,
    key: 'abcad9c',
    since: '2026-12-27',
    en: 'Put in order as five numbered steps: its own site, the film’s places, the page’s, where it sits, a last pass over every name. The errands the rules refused are no longer asked for the film, and no list of kinds left out. The page’s places are local ones first; of chains only where the weekly errands are done (the groceries, a pharmacy, a hardware store, by branch), no post office, parcel shop, bank or gas station. New: where the community sits — one sentence on what the city in its address hides, and three to five places farther out. Neither is filmed. The search budget is part of the prompt kept.',
    zh: '重新整理成五个编号的步骤：小区官网、片子的地方、页面的地方、它在哪、最后把所有名字过一遍。片子部分不再问规则本来就不收的日常办事，也不再要「没放的种类」。页面的地方先列本地的；连锁只留每周办事真去的（超市、一家药房、一家五金店，写分店全名），不要邮局、快递门店、银行、加油站。新增「它在哪」：一句话讲地址里的城市名看不出来的位置，外加 3–5 个更远的地方，这两样都不拍。搜索预算算进存档的 prompt。',
  },
];

/**
 * What tells one wording from another: the prompt from "STEP 1" on, where the
 * community it is about is no longer named. PURE.
 */
export function promptKey(prompt: string): string {
  const asked = prompt.slice(Math.max(0, prompt.indexOf('STEP 1')));
  return createHash('sha1')
    .update(asked.replace(/\s+/g, ' ').toLowerCase())
    .digest('hex')
    .slice(0, 7);
}

/** The key of the prompt as it is asked today: the newest wording of the newest version. PURE. */
export const newestResearchKey = (): string => {
  const last = RESEARCH_VERSIONS.at(-1);
  return last?.same?.at(-1)?.key ?? last?.key ?? '';
};

/** The version a stored prompt's key is a wording of. PURE. */
export function researchVersionOf(key: string): ResearchVersion | undefined {
  return RESEARCH_VERSIONS.find((r) => r.key === key || r.same?.some((w) => w.key === key));
}
