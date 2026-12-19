/**
 * A buyer's own page in two languages (phase1063.13). Owner, 2026-12-18, on
 * the pages made for one buyer: 「中英可以互换」 — three of the first five
 * buyers read Chinese, and the page is for them, not for search engines.
 *
 * This is the one place on the public site with Chinese in its chrome, and it
 * is kept to these pages (a list that holds a brief): CLAUDE.md §1 keeps the
 * product's own UI English, and the owner's word here is for an agent's
 * client reading their own shortlist.
 *
 * What stays as it is in both: a community's and a place's name, the agent's
 * own title and note (their words), the FMLS line under a home and the FMLS
 * notice (their required wording).
 *
 * The lines the server words in English — the brief, why a community is
 * there, a card's figures, a home's rooms and tags — are turned here by their
 * shape, so the server keeps one wording and the page two. A line this file
 * does not know is shown as it came. Pure.
 */
import type { PassReason } from '@percho/shared/picks';

export type Lang = 'en' | 'zh';

export const LANGS: readonly { key: Lang; label: string }[] = [
  { key: 'en', label: 'EN' },
  { key: 'zh', label: '中文' },
];

const same = (s: string) => s;

const EN = {
  text: 'Text',
  call: 'Call',
  email: 'Email',
  seeMap: (n: number) => `See all ${n} on a map`,
  exploreCommunity: 'Explore this neighborhood',
  exploreCity: 'Explore this city',
  asking: 'asking',
  homesFit: (n: number, fresh: number) =>
    fresh > 0
      ? `${n} for sale that fit · ${fresh} new`
      : `${n} ${n === 1 ? 'home' : 'homes'} for sale that ${n === 1 ? 'fits' : 'fit'}`,
  noHomesFit: 'No homes for sale that fit right now',
  moreOutside: (n: number) => `${n} more for sale here outside your search`,
  priceOnRequest: 'Price on request',
  newBuild: 'New build',
  updated: 'Updated',
  like: 'Like',
  maybe: 'Maybe',
  pass: 'Not for us',
  note: 'Note',
  notePlaceholder: (place: string) => `A note for your agent about ${place}`,
  saveNote: 'Save note',
  passReason: {
    far: 'Too far',
    old: 'Homes too old',
    price: 'Over budget',
    style: 'Not our style',
    other: 'Something else',
  } as Record<PassReason, string>,
  nearby: 'Nearby',
  highlights: 'Highlights',
  more: 'More ›',
  less: 'Less',
  map: 'Map',
  tools: 'Tools',
  loadFailed: 'That didn’t load. Tap to try again.',
  noTools: 'No tools for this place.',
  mapFailed: 'The map could not load.',
  shortlist: 'Your shortlist',
  shortlistEmpty: (agent: string) =>
    `Tap Like, Maybe or Not for us on the communities above, then send them to ${agent}.`,
  shortlistCount: (liked: number, maybe: number, passed: number) =>
    `${liked} liked · ${maybe} maybe · ${passed} not for us`,
  sentTo: (agent: string) => `Sent to ${agent}`,
  send: (agent: string) => `Send my shortlist to ${agent}`,
  sendChanges: (agent: string) => `Send my changes to ${agent}`,
  sendFailed: 'That didn’t go through. Please try again.',
  follow: (n: number) => `Follow ${n === 1 ? 'this community' : `these ${n} communities`}`,
  followLine: (agent: string) =>
    `Get an email when a home that fits lists here. ${agent} still sends you picks too.`,
  followDone: 'Done. We’ll email you when a home that fits lists here.',
  yourEmail: 'Your email',
  followButton: 'Follow',
  /** The lines the server words: shown as they came. */
  criteria: same,
  basis: same,
  figureValue: same,
  figureLabel: same,
  specs: same,
  tag: same,
  kind: same,
  toolGroup: same,
};

export type Words = typeof EN;

const KINDS: Record<string, string> = {
  'Groceries & errands': '买菜和日常',
  Shopping: '购物',
  'Eat & drink': '餐饮',
  'Things to do': '休闲娱乐',
  Outdoors: '户外',
  Schools: '学校',
};

const TAGS: Record<string, string> = { 'One level': '单层', 'No HOA': '无 HOA' };

/** "$650K – $850K" stays; "Under $600K", "4+ bedrooms", "Northview or Lambert High". */
function criteriaZh(s: string): string {
  const under = /^Under (\$\S+)$/.exec(s);
  if (under) return `${under[1]} 以内`;
  const beds = /^(\d+)\+ bedrooms$/.exec(s);
  if (beds) return `${beds[1]} 房以上`;
  const built = /^Built (\d{4}) or later( preferred)?$/.exec(s);
  if (built) return built[2] ? `优先 ${built[1]} 年以后建成` : `${built[1]} 年以后建成`;
  const near = /^Within (\d+) min of (.+)$/.exec(s);
  if (near) return `距 ${near[2]} ${near[1]} 分钟内`;
  if (s === 'One level preferred') return '优先单层';
  if (s === 'No HOA preferred') return '优先无 HOA';
  const school = /^(.+) (High|Middle)$/.exec(s);
  if (school?.[1]) {
    return `${school[1].replace(/ or /g, ' 或 ')} ${school[2] === 'High' ? '高中' : '初中'}`;
  }
  return s;
}

/** One part of the line under a community's name. */
function basisZh(s: string): string {
  const drive = /^(\d+) min to (.+)$/.exec(s);
  if (drive) return `到 ${drive[2]} ${drive[1]} 分钟`;
  const built = /^Built (\d{4}(?:–\d{4})?)$/.exec(s);
  if (built) return `${built[1]} 年建成`;
  const sold = /^(\d+) homes? that fits? sold here in the past year$/.exec(s);
  if (sold) return `过去一年成交 ${sold[1]} 套符合条件的`;
  const level = /^(\d+) one-level homes? for sale or sold this year$/.exec(s);
  if (level) return `今年在售或成交的单层 ${level[1]} 套`;
  const none = /^(\d+) homes? with no HOA for sale or sold this year$/.exec(s);
  if (none) return `今年在售或成交的无 HOA 房 ${none[1]} 套`;
  const dues = /^HOA about (\$\d+) a month$/.exec(s);
  if (dues) return `HOA 约 ${dues[1]}/月`;
  return s;
}

/** "4 bd · 4 ba · 2,805 sq ft · built 2019" */
function specsZh(s: string): string {
  return s
    .split(' · ')
    .map((part) => {
      const m = /^([\d,]+) (bd|ba|sq ft)$/.exec(part);
      if (m) return `${m[1]} ${m[2] === 'bd' ? '卧' : m[2] === 'ba' ? '卫' : '平方英尺'}`;
      const built = /^built (\d{4})$/.exec(part);
      return built ? `${built[1]} 年建` : part;
    })
    .join(' · ');
}

const ZH: Words = {
  text: '短信',
  call: '电话',
  email: '邮件',
  seeMap: (n) => `在地图上看全部 ${n} 个`,
  exploreCommunity: '看看这个小区',
  exploreCity: '看看这个城市',
  asking: '挂牌价',
  homesFit: (n, fresh) =>
    fresh > 0 ? `${n} 套符合条件的在售 · ${fresh} 套新上` : `${n} 套符合条件的在售房`,
  noHomesFit: '目前没有符合条件的在售房',
  moreOutside: (n) => `这里还有 ${n} 套在售，不在你的条件内`,
  priceOnRequest: '价格面议',
  newBuild: '新房',
  updated: '翻新',
  like: '喜欢',
  maybe: '再看看',
  pass: '不合适',
  note: '留言',
  notePlaceholder: (place) => `给经纪人留言：关于 ${place}`,
  saveNote: '保存留言',
  passReason: {
    far: '太远',
    old: '房子太旧',
    price: '超预算',
    style: '不是我们喜欢的风格',
    other: '其他原因',
  },
  nearby: '周边',
  highlights: '亮点',
  more: '更多 ›',
  less: '收起',
  map: '地图',
  tools: '工具',
  loadFailed: '没有加载出来，点一下重试。',
  noTools: '这里暂时没有工具链接。',
  mapFailed: '地图没有加载出来。',
  shortlist: '你的选择',
  shortlistEmpty: (agent) => `在上面的小区点“喜欢”“再看看”或“不合适”，然后发给 ${agent}。`,
  shortlistCount: (liked, maybe, passed) => `喜欢 ${liked} · 再看看 ${maybe} · 不合适 ${passed}`,
  sentTo: (agent) => `已发给 ${agent}`,
  send: (agent) => `把我的选择发给 ${agent}`,
  sendChanges: (agent) => `把修改发给 ${agent}`,
  sendFailed: '没有发出去，请再试一次。',
  follow: (n) => (n === 1 ? '关注这个小区' : `关注这 ${n} 个小区`),
  followLine: (agent) => `有符合条件的新房上市时发邮件给你。${agent} 也会继续给你推荐。`,
  followDone: '好了。这里有符合条件的新房上市时会发邮件给你。',
  yourEmail: '你的邮箱',
  followButton: '关注',
  criteria: criteriaZh,
  basis: basisZh,
  figureValue: (s) => s.replace(/^(\d+) min$/, '$1 分钟'),
  figureLabel: (s) =>
    s === 'schools' ? '学区' : s === 'asking' ? '挂牌价' : s.replace(/^to /, '到 '),
  specs: specsZh,
  tag: (s) => TAGS[s] ?? s.replace(/^HOA (\$\d+)\/mo$/, 'HOA $1/月'),
  kind: (s) => KINDS[s] ?? s,
  toolGroup: same,
};

export const WORDS: Record<Lang, Words> = { en: EN, zh: ZH };
