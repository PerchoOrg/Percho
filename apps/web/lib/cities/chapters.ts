/**
 * A city film is told in CHAPTERS that stand alone (phase345). PURE.
 *
 * Owner 2026-11-16: "一个city视频很长 不是所有人都对历史或者前面的介绍感兴趣 比如
 * 有人只想看不同城市的学区部分 … 模块化内容 可以让人自主选择", then "每一个章节可以
 * 做得独立一些可以单独拉出来看 … 每个city尽量覆盖". So every city draws on one
 * list of chapters, a viewer jumps to the one they came for, and the four a
 * buyer compares cities by are in every film.
 *
 * The schema (`lib/zod/city-profile.ts`) only knows the chapter names. These
 * rules are checked when a profile is WRITTEN (`upsert-city-profile.ts`), not
 * when it is read: a stored film from before the list must still parse, or its
 * city page disappears.
 */
import type { CityFilmChapter, CityFilmLine } from '@/lib/zod/city-profile';

/**
 * The few SECTIONS a viewer navigates by (phase348). Twelve chapters is how a
 * film is WRITTEN; eleven names on a phone card is a wall — owner 2026-11-17:
 * "不要太多太密 大致的划分几个就好". So the city page's chips show these five,
 * each a run of chapters, and /review heads a film's photographs by them. The
 * card did too until phase1410.
 */
export const CITY_FILM_SECTIONS = [
  {
    key: 'about',
    label: 'Overview',
    chapters: ['overview', 'signature', 'history', 'growth', 'future'],
  },
  { key: 'schools', label: 'Schools', chapters: ['schools'] },
  { key: 'homes', label: 'Homes', chapters: ['homes'] },
  { key: 'commute', label: 'Commute', chapters: ['commute'] },
  { key: 'life', label: 'Life', chapters: ['daily', 'outdoor', 'downtown', 'events'] },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  chapters: readonly CityFilmChapter[];
}>;

/**
 * An AREA film's sections (phase1262): a metro area — "Greater Atlanta" — is
 * told to someone moving there, who has to choose where in it to live. Owner
 * 2026-12-24: 「不要和city完全一样 要说moving的人关心的事情」, then, of these five,
 * 「这五章可以作为影片」. A chapter each; the fifth is the weather and the
 * weekends — what a place costs you is on its page's Facts, not in the film
 * (「不用在片子里刻意说缺点 我们有facts 部分」).
 */
export const AREA_FILM_SECTIONS = [
  { key: 'where', label: 'Where to live', chapters: ['where'] },
  { key: 'budget', label: 'Budget', chapters: ['budget'] },
  { key: 'commute', label: 'Commute', chapters: ['commute'] },
  { key: 'costs', label: 'Costs', chapters: ['costs'] },
  { key: 'life', label: 'Life', chapters: ['living'] },
] as const satisfies ReadonlyArray<{
  key: string;
  label: string;
  chapters: readonly CityFilmChapter[];
}>;

/** An area film's chapters, in the order it tells them. */
export const AREA_FILM_CHAPTERS = AREA_FILM_SECTIONS.map((s) => s.chapters[0]);

/**
 * What a section takes of the film, about (phase354).
 *
 * The card draws the sections as a timeline: a dot where one hands over to the
 * next and each section's name under its own stretch (owner 2026-11-18: "把字放
 * 到对应的区间下面 … 确定一个区间最少时长 不完全均匀可以接受 但是某个太短不好看").
 * A name needs room: 15% of the narrowest card (343 pt) is 51 pt, which the
 * longest name, "Commute", fits at a point under full size. Below that the
 * names collide — Alpharetta's Homes was 9% and Commute 8%.
 *
 * The card has drawn no sections since phase1410. The share stays for what it
 * does to the film (owner 2026-12-28, when phase1436 had taken it out: 「这条规则
 * 一定程度上平衡了几个部分 打下一个好的基础 不要删 … 不强求这个 可以上下浮动」): a
 * mark to aim at. A section short of it is given more good pictures first
 * (`fillStills`), then held a little longer with none past `HOLD_MAX_S`, and
 * what is still short stays so, a note.
 */
export const MIN_SECTION_SHARE = 0.15;

/**
 * The sections that take less of the film than a section may, a line each.
 * `parts` is the film in order: each line's chapter and how long it runs.
 */
export function shortSections(
  parts: ReadonlyArray<{ chapter: string | undefined; seconds: number }>,
): string[] {
  const total = parts.reduce((a, p) => a + p.seconds, 0);
  if (total <= 0) return [];
  const bySection = new Map<string, number>();
  for (const part of parts) {
    const section = part.chapter ? sectionOf(part.chapter) : null;
    if (section) bySection.set(section.label, (bySection.get(section.label) ?? 0) + part.seconds);
  }
  const need = Math.ceil(total * MIN_SECTION_SHARE);
  return [...bySection]
    .filter(([, seconds]) => seconds / total < MIN_SECTION_SHARE)
    .map(
      ([label, seconds]) =>
        `the "${label}" section runs ${Math.round(seconds)}s, ${Math.round((seconds / total) * 100)}% of the film, under ${Math.round(MIN_SECTION_SHARE * 100)}% (about ${need}s here)`,
    );
}

/** The most a short section's pictures are held past its voice, all of them together. */
export const MAX_SECTION_STRETCH_S = 3;

/**
 * Seconds to add to each section short of `MIN_SECTION_SHARE`, as far as
 * `MAX_SECTION_STRETCH_S` goes toward it (phase1022.3). Flowery Branch's
 * Schools, rewritten after the owner took out its only Cherokee Bluff photo,
 * ran 16 s where the floor was 17 and the plan refused the film for a second
 * (owner 2026-12-11: 「永远不要退稿」). Its photos are held that much longer
 * instead — a pause, not a refusal. Rounded up to half a second. PURE.
 */
export function sectionStretch(
  parts: ReadonlyArray<{ chapter: string | undefined; seconds: number }>,
): Map<string, number> {
  const total = parts.reduce((a, p) => a + p.seconds, 0);
  const bySection = new Map<string, number>();
  for (const part of parts) {
    const section = part.chapter ? sectionOf(part.chapter) : null;
    if (section) bySection.set(section.key, (bySection.get(section.key) ?? 0) + part.seconds);
  }
  const out = new Map<string, number>();
  if (total <= 0) return out;
  // Seconds given to one section make the film longer and another's share
  // smaller (phase1300: Schools and Commute both short), so it is worked out
  // again until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [key, seconds] of bySection) {
      const others = [...out].reduce((a, [k, d]) => (k === key ? a : a + d), 0);
      const film = total + others;
      if (seconds / film >= MIN_SECTION_SHARE) continue;
      // (s + d) / (T + d) ≥ share  ⇔  d ≥ (share·T − s) / (1 − share)
      const d = Math.min(
        MAX_SECTION_STRETCH_S,
        Math.ceil(((MIN_SECTION_SHARE * film - seconds) / (1 - MIN_SECTION_SHARE)) * 2 - 1e-9) / 2,
      );
      if (d > (out.get(key) ?? 0)) {
        out.set(key, d);
        changed = true;
      }
    }
  }
  return out;
}

/** A part of a city's film, or of a metro area's: its section's key. */
export type FilmPart = (typeof CITY_FILM_SECTIONS | typeof AREA_FILM_SECTIONS)[number]['key'];

/** The section a chapter belongs to; null for a key that is not a chapter. */
export function sectionOf(chapter: string): { key: FilmPart; label: string } | null {
  const section = [...CITY_FILM_SECTIONS, ...AREA_FILM_SECTIONS].find((s) =>
    (s.chapters as readonly string[]).includes(chapter),
  );
  return section ? { key: section.key, label: section.label } : null;
}

/**
 * A film's segments, re-filed under their SECTION — what the card and the
 * pages group by. A segment whose bucket is not a chapter is left as it is.
 */
export function bySection<T extends { bucket?: string; bucketLabel?: string }>(
  segments: readonly T[],
): T[] {
  return segments.map((segment) => {
    const section = segment.bucket ? sectionOf(segment.bucket) : null;
    return section ? { ...segment, bucket: section.key, bucketLabel: section.label } : segment;
  });
}

/**
 * The order a film tells its sections in, by label: "Overview → Life →
 * Schools → Homes → Commute". No two cities share one (owner 2026-12-06:
 * 「叙事顺序不要同质化」).
 */
export function sectionOrder(lines: ReadonlyArray<{ chapter?: string }>): string[] {
  const order: string[] = [];
  for (const line of lines) {
    const label = line.chapter ? sectionOf(line.chapter)?.label : undefined;
    if (label && order[order.length - 1] !== label) order.push(label);
  }
  return order;
}

/** In every city's film — what a buyer compares cities by. */
export const REQUIRED_CHAPTERS: readonly CityFilmChapter[] = [
  'overview',
  'schools',
  'homes',
  'commute',
];

/**
 * Why the script is not a film of chapters, one line per problem; empty when
 * it is. What it checks is what makes a chapter something a viewer can jump
 * to: every line is in one, each is ONE unbroken block, the four required are
 * there, the film opens on the overview, and a `signature` chapter has a name —
 * and that each SECTION's chapters sit together, since a section is one stretch
 * of the bar.
 */
export function chapterProblems(lines: readonly CityFilmLine[], signature?: string): string[] {
  const problems: string[] = [];
  const blocks: CityFilmChapter[] = [];
  lines.forEach((line, i) => {
    if (!line.chapter) {
      problems.push(`line ${i + 1} ("${line.say.slice(0, 40)}…") has no chapter`);
      return;
    }
    if (blocks[blocks.length - 1] !== line.chapter) blocks.push(line.chapter);
  });

  const seen = new Set<CityFilmChapter>();
  for (const chapter of blocks) {
    if (seen.has(chapter)) {
      problems.push(
        `"${chapter}" is told in two places — a chapter is one block, so it can be watched alone`,
      );
    }
    seen.add(chapter);
  }

  const sections: string[] = [];
  for (const chapter of blocks) {
    const label = sectionOf(chapter)?.label ?? chapter;
    if (sections[sections.length - 1] !== label) sections.push(label);
  }
  for (const label of new Set(sections.filter((l, i) => sections.indexOf(l) !== i))) {
    const members = CITY_FILM_SECTIONS.find((s) => s.label === label)?.chapters.join(', ');
    problems.push(`the "${label}" section is split — keep its chapters together (${members})`);
  }

  for (const required of REQUIRED_CHAPTERS) {
    if (!seen.has(required)) problems.push(`no "${required}" chapter — every city has one`);
  }
  if (blocks.length > 0 && blocks[0] !== 'overview') {
    problems.push('the film opens on the overview');
  }
  if (seen.has('signature') && !signature) {
    problems.push('the "signature" chapter needs its name — set film.signature ("Golf")');
  }
  return problems;
}
