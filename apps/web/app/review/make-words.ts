/**
 * The words of /review's production table (phase1309), in the two languages
 * the page speaks (`words.ts`, phase1272). The table's own names — a part, a
 * track, what a version changed — are in `lib/content/parts.ts` and
 * `versions.ts`, each in both.
 */
import type { Maker, Start } from '@/lib/content/parts';
import type { MakeState } from '@/lib/review/production';
import type { Level } from '@/lib/review/queue-view';
import type { SectionKey } from '@/lib/review/wider-research';
import type { ReviewLang } from './words';

export interface MakeWords {
  lang: ReviewLang;
  tabs: { list: string; pipeline: string; versions: string };
  pipelineHint: string;
  step: string;
  by: string;
  layer: string;
  layers: Record<'research' | 'pictures' | 'lines' | 'page', string>;
  makers: Record<Maker, string>;
  starts: Record<Start, string>;
  noSuchPart: string;
  behind: (n: number) => string;
  levels: Record<Level, string>;
  states: Record<MakeState, string>;
  /** What each of them means, under the figures. */
  statesHint: string;
  listed: string;
  ofFmls: (pct: string) => string;
  counted: (day: string) => string;
  areaList: string;
  /** An area's film is cut and kept off air: it has no card or page yet. */
  areaCut: string;
  place: string;
  city: string;
  rank: string;
  share: string;
  research: string;
  facts: string;
  board: string;
  noRow: string;
  none: string;
  open: string;
  close: string;
  noResearch: string;
  /** A city's or a metro area's research (`WiderResearch.tsx`). */
  officialSite: string;
  noOfficialSite: string;
  factsNotAsked: string;
  sections: Record<SectionKey, string>;
  everyState: string;
  versionsHint: string;
  prompt: string;
  rules: string;
  since: string;
  changed: string;
  onShow: string;
  allPlaces: string;
  current: string;
  before: string;
  notStamped: string;
  /** Before a later wording of a version: the part it asks for is the same. */
  sameWording: string;
  item: string;
  version: string;
  /** Places on show made by an older version. */
  behindCol: string;
  everyLevel: string;
  history: (n: number) => string;
  /** Opens a track's line when it has no earlier version, only rewordings or unversioned places. */
  more: string;
}

const en: MakeWords = {
  lang: 'en',
  tabs: { list: 'Places', pipeline: 'Pipeline', versions: 'Versions' },
  pipelineHint:
    'Every step in the order a place goes through it: who does it, how it starts at each level, the version it stands at. Red: places on show made by an older version that comes out otherwise than today’s.',
  step: 'Step',
  by: 'By',
  layer: 'A redo touches',
  layers: {
    research: 'the whole film',
    pictures: 'the board (your review)',
    lines: 'the lines only',
    page: 'the page only',
  },
  makers: {
    codex: 'Codex',
    'photo-model': 'Photo model',
    'voice-model': 'Voice model',
    'gemini-text': 'Gemini (words)',
    maps: 'Google Maps',
    mac: 'The Mac',
    code: 'Code',
    person: 'A person',
  },
  starts: {
    queue: 'by itself, next in line',
    daily: 'every day',
    run: 'in a run',
    pass: 'after a pass',
    hand: 'by hand',
  },
  noSuchPart: '—',
  behind: (n) => `${n} behind`,
  levels: { community: 'Communities', city: 'Cities', area: 'Metro areas' },
  states: {
    none: 'Not started',
    researched: 'Researched',
    begun: 'Begun',
    board: 'On a board',
    show: 'On show',
  },
  statesHint:
    'Researched: only the research is done, no film is begun. Begun: past the research — finding photos, choosing shots — with no board yet, or stopped on the way. On a board: a board is with you, or being fixed or rendered.',
  listed: 'On the list',
  ofFmls: (pct) => `${pct} of FMLS sales`,
  counted: (day) => `counted ${day}`,
  areaList: 'the Census list',
  areaCut: 'Cut, off air',
  place: 'Place',
  city: 'City',
  rank: '#',
  share: 'Share of sales',
  research: 'Research',
  facts: 'Facts',
  board: 'Board rules',
  noRow: 'no row yet',
  none: '—',
  open: 'Research',
  close: 'Close',
  noResearch: 'No research is kept for this place.',
  officialSite: 'Official site:',
  noOfficialSite: 'No official site found',
  factsNotAsked: 'Facts · not asked for yet',
  sections: {
    story: 'How the film could tell it',
    apart: 'What sets it apart from its neighbours',
    tradeoffs: 'What living there trades off',
    housing: 'Its homes',
    places: 'Places for the film',
    known: 'Everyday places, for its page',
    schools: 'Schools',
    compared: 'Compared with',
    skipped: 'Kinds left out, and why',
    parts: 'How the area divides',
    figures: 'Figures for the film',
  },
  everyState: 'All',
  versionsHint:
    'Every prompt and rule set that decides content, a line each. A version is a change that makes the part come out otherwise; a rewording that asks the same is listed under its version. “On show” counts places whose film is on show, by the run that film was cut from; “All places” adds the ones on older versions after the +.',
  prompt: 'prompt',
  rules: 'rules',
  since: 'Since',
  changed: 'What changed',
  onShow: 'On show',
  allPlaces: 'All places',
  current: 'now',
  before: 'before versions were kept',
  notStamped: 'No place has a record of this yet.',
  sameWording: 'same version, reworded',
  item: 'What',
  version: 'Now',
  behindCol: 'Behind',
  everyLevel: 'Every level',
  history: (n) => `Earlier versions (${n})`,
  more: 'More',
};

const zh: MakeWords = {
  lang: 'zh',
  tabs: { list: '地方', pipeline: '管线', versions: '版本' },
  pipelineHint:
    '按一个地方走过的顺序列出每一步：谁来做、每一级怎么启动、现在第几版。红字：已上线、且是用结果不同的旧版本做的地方数。',
  step: '步骤',
  by: '谁做',
  layer: '重做会动到',
  layers: {
    research: '整部片子',
    pictures: '编排（要你审）',
    lines: '只动台词',
    page: '只动页面',
  },
  makers: {
    codex: 'Codex',
    'photo-model': '读图模型',
    'voice-model': '配音模型',
    'gemini-text': 'Gemini（文字）',
    maps: 'Google Maps',
    mac: 'Mac',
    code: '代码',
    person: '人',
  },
  starts: {
    queue: '自动排队',
    daily: '每天自动',
    run: '随整串跑',
    pass: '通过后自动',
    hand: '手动',
  },
  noSuchPart: '—',
  behind: (n) => `${n} 个落后`,
  levels: { community: 'Community', city: '城市', area: '都会区' },
  states: {
    none: '未开始',
    researched: '已调研',
    begun: '制作中',
    board: '有 board',
    show: '已上线',
  },
  statesHint:
    '已调研：只做完调研，片子还没开始。制作中：调研之后的步骤已经开始（找照片、选镜头），但还没出 board，或者停在半路。有 board：在等你审，或正在换照片、渲染。',
  listed: '名单',
  ofFmls: (pct) => `占 FMLS 成交额 ${pct}`,
  counted: (day) => `${day} 统计`,
  areaList: '人口普查名单',
  areaCut: '已出片（未上线）',
  place: '地方',
  city: '城市',
  rank: '#',
  share: '成交额占比',
  research: '调研',
  facts: 'Facts',
  board: '编排规则',
  noRow: '还没建行',
  none: '—',
  open: '调研结果',
  close: '收起',
  noResearch: '这个地方没有保存的调研。',
  officialSite: '官方网站：',
  noOfficialSite: '没找到官方网站',
  factsNotAsked: 'Facts · 还没有问过',
  sections: {
    story: '片子可以怎么讲',
    apart: '和周边城市有什么不同',
    tradeoffs: '住在这里要权衡的',
    housing: '住宅',
    places: '片子用的地方',
    known: '日常去处（放在页面上）',
    schools: '学校',
    compared: '拿来比较的城市',
    skipped: '没放的种类和原因',
    parts: '都会区怎么分片',
    figures: '片子用的数据',
  },
  everyState: '全部',
  versionsHint:
    '每一个决定内容的 prompt 和规则，一行一项。「版本」指做出来的东西会不一样的改动；只是换措辞、结果一样的，列在所属版本下面，不单独算。「已上线」只数片子在线上的地方，按那部片子所用的那次 run 算；「全部地方」里 + 后面是还在旧版本上的。',
  prompt: 'prompt',
  rules: '规则',
  since: '开始于',
  changed: '改了什么',
  onShow: '已上线',
  allPlaces: '全部地方',
  current: '当前',
  before: '开始记版本之前',
  notStamped: '还没有任何地方有这一项的记录。',
  sameWording: '同一版，改过措辞',
  item: '项',
  version: '现在',
  behindCol: '落后',
  everyLevel: '各层通用',
  history: (n) => `更早的版本（${n}）`,
  more: '更多',
};

export const makeWordsOf = (lang: ReviewLang): MakeWords => (lang === 'zh' ? zh : en);
