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
 * It begins at 1 (phase1390), and version 1 takes in both wordings of late
 * December (phase1416): numbered 7 and 8 until then, they find the same places
 * for the film. On eight communities the later one gave back 57% of the places
 * on file, and the earlier one asked a second time 53%. Owner 2026-12-28:
 * 「如果片子里的地方基本没啥变化 你从系统里应该不区分旧版和新版 都是v1」.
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
    key: 'c5832bf',
    since: '2026-12-22',
    en: 'The community’s own site first, then the film’s places: no chains, the three schools however far they are. Then the places around, for its page.',
    zh: '先看小区官网，再列片子的地方：不放连锁，三所学校再远也列。然后是页面用的周边地方。',
    same: [
      {
        key: 'f32d3e8',
        since: '2026-12-23',
        en: 'The facts began to be asked for inside this prompt.',
        zh: 'facts 开始放在这个 prompt 里一起问。',
      },
      {
        key: '4b29ff1',
        since: '2026-12-23',
        en: 'A fact never calls a school “zoned” or “assigned”.',
        zh: 'fact 里不说某所学校是「划片」或「分配」的。',
      },
      {
        key: 'b5c0685',
        since: '2026-12-24',
        en: 'A school’s line says what it is and how near, never whom it serves.',
        zh: '学校那一行只说是什么学校、多近，不说招谁。',
      },
      {
        key: '3e7fde3',
        since: '2026-12-25',
        en: 'The facts asked by a list, up to five a side.',
        zh: 'facts 按清单问，每边最多 5 条。',
      },
      {
        key: 'b15abc4',
        since: '2026-12-25',
        en: 'The facts are no longer asked for here: they are an ask of their own.',
        zh: 'facts 不在这里问了，另外单独问。',
      },
      {
        key: 'fd9a7ee',
        since: '2026-12-27',
        en: 'The age rule of a 55+ community is no longer asked for here: it is one of the facts.',
        zh: '55+ 小区的年龄规定不在这里问了，归到 facts。',
      },
      {
        key: 'abcad9c',
        since: '2026-12-27',
        en: 'Put in order as five numbered steps. The page’s places are local ones first, and of chains only where the weekly errands are done. Where the community sits is asked too, in a sentence and three to five places farther out. The film’s places come out as before.',
        zh: '整理成五个编号的步骤。页面的地方先列本地的，连锁只留每周办事真去的；多问一句它在哪，加 3–5 个更远的地方。片子的地方和之前一样。',
      },
    ],
  },
];

/**
 * The wordings before version 1 (numbered 1 to 6 until phase1390, their
 * history in `docs/pipelines/versions-before-launch.md`): a stored prompt with
 * one of these keys is an older one, whatever day it was asked.
 */
const BEFORE_THE_FIRST: ReadonlySet<string> = new Set([
  'a7fa3c8',
  '770b290',
  'cd50429',
  'd4a222b',
  '39da431',
  '3cf4a8d',
]);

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

/** The version a stored prompt's key is a wording of, 0 for one before the first; undefined when no list knows it. PURE. */
export function researchVersionOf(key: string): number | undefined {
  if (BEFORE_THE_FIRST.has(key)) return 0;
  return RESEARCH_VERSIONS.find((r) => r.key === key || r.same?.some((w) => w.key === key))?.v;
}
