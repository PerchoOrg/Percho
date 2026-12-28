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
 * It begins at 1 with the wording of 2026-12-27, as every track does
 * (`content/versions.ts`, phase1390).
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
    key: 'abcad9c',
    since: '2026-12-27',
    en: 'Five numbered steps: the community’s own site; the film’s places (no chains, the three schools however far); the page’s places, local ones first and of chains only where the weekly errands are done; where the community sits, in one sentence and three to five places farther out; a last pass over every name. The facts are an ask of their own.',
    zh: '五个编号的步骤：小区官网；片子的地方（不放连锁，三所学校再远也列）；页面的地方，先列本地的，连锁只留每周办事真去的；它在哪，一句话加 3–5 个更远的地方；最后把所有名字过一遍。facts 另外单独问。',
  },
];

/**
 * The wordings before version 1 (phase1390; numbered 1 to 7 until then, their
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
  'c5832bf',
  'f32d3e8',
  '4b29ff1',
  'b5c0685',
  '3e7fde3',
  'b15abc4',
  'fd9a7ee',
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
