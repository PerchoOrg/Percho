import {
  type MarkReason,
  REASON_HINTS,
  REVIEW_CHECKLIST,
  type ShotGroup,
  isPhotoProblem,
} from '@/lib/review/board-view';
import { type Mark, markWords } from '@/lib/review/photo-marks';
import { MARK_REASON } from '@/lib/review/photo-page';
/**
 * The words of /review in English and in Chinese (phase1272; owner
 * 2026-12-25: 「能不能给review页面也支持中文？？」). A reviewer picks one at the
 * top of the page; it is kept in a cookie, and a browser that asks for Chinese
 * starts in it. The rest of the console stays in English (CLAUDE.md §1).
 *
 * What stays as written in both: names of places and people, the lines a
 * film speaks, a board's note from the pipeline, and an error from the
 * server. What is stored stays English — a reason is written to the table as
 * its English label and only shown here in Chinese. Pure.
 */
import { type Level, ago as agoEn, stamp as stampEn } from '@/lib/review/queue-view';

export const REVIEW_LANGS = ['en', 'zh'] as const;
export type ReviewLang = (typeof REVIEW_LANGS)[number];
export const REVIEW_LANG_COOKIE = 'percho-review-lang';

export type QueueWords = Record<
  'make' | 'review' | 'fixing' | 'rendering' | 'show' | 'waiting',
  { title: string; hint: string }
>;
type Did = 'passed' | 'shown' | 'sentBack';

const films = (n: number) => `${n} film${n === 1 ? '' : 's'}`;

const EN = {
  levels: {
    area: { one: 'Metro area', many: 'Metro areas' },
    city: { one: 'City', many: 'Cities' },
    community: { one: 'Community', many: 'Communities' },
  } as Record<Level, { one: string; many: string }>,
  stamp: stampEn,
  ago: agoEn,
  /** A word the server puts on a shot (its kind, source, a flag), as the reader reads it. */
  term: (s: string) => s,
  /** A stored reason as the reader reads it. */
  reason: (r: string) => r,
  hint: (r: MarkReason): string | undefined => REASON_HINTS[r],
  markLabel: markWords,
  checklist: REVIEW_CHECKLIST as readonly string[],
  noOwnFootage: 'No community footage',
  someone: 'someone',
  failed: 'failed',
  stopped: (e: string) => `Stopped: ${e}`,
  reviewing: (who: string) => `${who} is reviewing`,

  queues: {
    make: {
      title: 'To make',
      hint: 'Everything there is to film and where it stands. The number is communities researched with no board yet.',
    },
    review: {
      title: 'To review',
      hint: 'Your turn. Tap any photo that is wrong, then Pass or Send back.',
    },
    fixing: {
      title: 'Fixing',
      hint: 'Nothing to do. The Mac is replacing the photos sent back; the board returns to To review.',
    },
    rendering: {
      title: 'Rendering',
      hint: 'Nothing to do. The Mac is making the film; it goes on show when ready.',
    },
    show: {
      title: 'On show',
      hint: 'Every place on show, with a film or a basic card. Watch a film, change its photos or their order, or send it back with a note.',
    },
    waiting: {
      title: 'Need photos',
      hint: 'Parked: too few photos inside the community, or a shot with no better photo to take. Open one to see why, and review it again if you would pass it.',
    },
  } as QueueWords,

  shownKinds: { video: 'Video', basic: 'Basic' },
  basicHint:
    'Places with no film, and their photos. The one marked Cover is what people see, on the card and on its Explore page; the rest are kept here and not shown. Tap another photo to make it the cover. Take off is for a photo that should never be used.',
  basicCover: 'Cover',
  basicMakeCover: 'Make cover',
  basicTakeOff: 'Take off',
  basicPutBack: 'Put back',
  basicOut: 'Off the card',
  /** What a community's own photo is of. */
  basicKind: (k: string) => k.charAt(0).toUpperCase() + k.slice(1),

  promptChange: (r: { en: string; zh: string }) => r.en,
  noVersion: 'no version',
  olderVersion: 'older',
  promptAsked: 'The prompt asked',
  ownSite: 'Its own site:',
  noOwnSite: 'No site of its own found',
  filmPlaces: 'Places for the film',
  pagePlaces: 'Places around, for its page',
  fartherPlaces: 'Farther out: where it sits',
  kindsSkipped: 'Kinds left out, and why',

  activityHint: 'Who reviewed what this week.',
  activity: 'Activity',
  all: (n: number) => `All ${n}`,
  newestFirst: 'Newest first ⇅',
  oldestFirst: 'Oldest first ⇅',
  list: 'List',
  cards: 'Cards',
  previous: '← Previous',
  next: 'Next →',
  pageOf: (page: number, pages: number, total: number) =>
    `Page ${page} of ${pages} · ${total} in all`,
  city: 'City',
  everyCity: 'Every city',
  findByName: 'Find by name',

  youReviewing: 'You are reviewing',
  replacing: 'Replacing the shots sent back',
  passedOnMac: (who: string) => `Passed by ${who} · on the Mac mini`,
  goingOnShow: 'Going on show…',
  shownBy: (who: string, ago: string) => `Put on show by ${who} · ${ago}`,
  shots: (n: number) => `${n} shots`,
  boardV: (v: number) => `board v${v}`,
  nNew: (n: number) => `${n} new`,
  cameInAgo: (at: string, ago: string) => `Came in ${at} · ${ago}`,
  thisWeek: 'This week',
  boardsPassed: 'Boards passed',
  sentBack: 'Sent back',
  putOnShow: 'Put on show',
  nothingThisWeek: 'Nothing reviewed this week.',
  did: (did: Did, shots: number) =>
    did === 'passed'
      ? 'passed'
      : did === 'shown'
        ? 'put on show'
        : `sent back ${shots} shot${shots > 1 ? 's' : ''}`,
  whySentBack: 'Why shots were sent back · this week',
  noneYet: 'None yet.',
  reasonsBecomeRules:
    'A reason that keeps coming back becomes a pipeline rule, so the same kind of photo stops reaching a board.',
  nothingHere: 'Nothing here right now.',
  stoppedPlaces: (n: number) => `Stopped before a board: no photo of the community · ${n}`,
  stoppedNote:
    'Neither the web nor the FMLS listings had a photo of the community itself, so no shots were chosen. Made again when there are some.',
  noFootageFilms: (n: number) => `Films without community footage · ${n}`,
  noFootageNote:
    "Filmed from the places around them. Film again when photos of the community itself come in (an agent's Spotlight, a shoot).",
  since: (d: string) => `since ${d}`,

  shownTime: (area: boolean, at: string, ago: string, who: string | null) =>
    `${area ? 'Cut, on no card yet,' : 'On show since'} ${at} (${ago})${who ? ` by ${who}` : ''}`,
  passedTime: (at: string, ago: string, who: string | null) =>
    `Passed ${at} (${ago})${who ? ` by ${who}` : ''}`,
  cameInTime: (at: string, ago: string) => `Came in ${at} (${ago})`,

  keyBad: 'Tap once: a bad photo, out of every film',
  keyOff: 'Twice: a good photo, not in this film',
  keyClear: 'Three times: clear',
  keyWhy: 'A marked photo’s label says why',
  keyMove:
    'Drag a photo to move it, it goes under the line it lands on (a city’s line holds four at most); the arrow on it makes it the first',
  opener: 'Opens the film',
  groups: {
    own: 'The community itself',
    schools: 'Schools',
    outdoors: 'Parks and the outdoors',
    eat: 'Food and drink',
    do: 'Things to do',
    shop: 'Shops and errands',
    around: 'Getting around and the practical',
    // The parts of a city's film, and of a metro area's.
    about: 'Overview',
    homes: 'Homes',
    commute: 'Commute',
    life: 'Life',
    where: 'Where to live',
    budget: 'Budget',
    costs: 'Costs',
  } satisfies Record<ShotGroup, string> as Record<ShotGroup, string>,
  putFirst: 'Make it the first',
  moved: 'You changed the order. The lines are the same and stay with their photos.',
  openingMoved: 'The film now opens on another line.',
  betterTold: 'Better have the lines written again.',
  cardsLeft: (cards: string[]) =>
    `No photo is left for ${cards.length === 1 ? 'a number card' : 'number cards'}, so the film will not show: ${cards.join('; ')}.`,
  tellAgain: 'Write the lines again for this order',
  tellAgainHint:
    'About two minutes. It comes back to To review with the new lines before anything is rendered.',
  orderBack: 'Undo the order',
  tellingAgain: 'Lines being written again · it comes back to To review',
  nMoved: (n: number) => `order changed in ${n}`,
  confirmMoved: (n: number) => `${films(n)} in the order you set.`,
  sentBackToReplace: (n: number) => `Sent back · ${n} to replace`,
  passedLook: 'Passed · rendering, for a look only',
  passedShow: 'Passed · rendering, then on show',
  passedSwap: (n: number) => `Passed · ${n} refused on another board, replaced first`,
  lookingForMore: 'Sent to look for more photos',
  confirmPass: (n: number) => `Pass ${films(n)}: rendered and put on show.`,
  confirmArea: 'A metro area’s film is only rendered: the app has no place for it yet.',
  confirmSendBack: (n: number, photos: number) =>
    `Send back ${films(n)}: ${photos} photos replaced.`,
  photos: (n: number) => `${n} photos`,
  nBad: (n: number) => `${n} bad`,
  nOff: (n: number) => `${n} not in this film`,
  pageDone: 'This page is done.',
  sending: 'Sending…',
  passN: (n: number) => `Pass ${n}`,
  sendBackN: (n: number) => `Send back ${n}`,
  loading: 'Loading…',
  nextPage: 'Next page',
  aboutSeconds: (s: number) => `about ${s} s`,
  nobodyLooked: (n: number) => `${n} nobody has looked at`,
  onlyTheNew: (n: number) => `Only the ${n} new`,
  showAll: (n: number) => `Show all ${n}`,
  tooFewAsk:
    'Too few photos inside the community? Percho looks for more once; if it finds none, the film waits for someone to add photos.',
  tooFew: 'Too few photos',
  pass: 'Pass',
  stale:
    'The film was planned again since this board was opened. Leave it; a new board comes with the new plan.',
  photoAria: (n: number, label: string) => `Photo ${n}${label ? `, ${label}` : ''}`,
  isNew: 'New',
  whyAria: (n: number) => `Why photo ${n} is marked`,
  largeAria: (n: number) => `Photo ${n}, large`,
  largeTitle: 'Large, with every reason',

  shotAria: (n: number) => `Shot ${n}`,
  nOf: (n: number, last: number) => `${n} of ${last}`,
  close: 'Close',
  noName: 'No name',
  aiMotion: 'AI motion',

  factsPerk: 'Perks',
  factsKnow: 'Good to know',
  factsHeadsUp: 'Heads up',
  factsOnPage: 'Facts · on the community’s page now',
  factsToCome:
    'Facts as research found them · in plain words on the community’s page once this film passes',
  factsKept: 'Facts · kept for this place, on no page yet',
  factsNone: 'No facts found for this place.',
  factsTap: 'Tap one to leave it out',
  factsOut: 'Left out',
  factsFromNotes: 'from the research notes',
  nFactsOut: (n: number) => `${n} fact${n === 1 ? '' : 's'} left out`,
  confirmFacts: (n: number) =>
    `Leave ${n} fact${n === 1 ? '' : 's'} out: off the community’s page, and not back on it later.`,
  takeFactsOff: (n: number) => `Take ${n} off the page`,
  confirmFactsKept: (n: number) =>
    `Leave ${n} fact${n === 1 ? '' : 's'} out: not printed when its page is built, and not back later.`,
  leaveFactsOut: (n: number) => `Leave ${n} out`,

  badPhoto: 'Bad photo',
  badSays: 'out of every film',
  goodPhoto: 'Good photo, not for this film',
  goodSays: 'other films may use it',
  somethingElse: 'Something else…',
  noteAsk: 'Say what is wrong, then Enter',
  noteLabel: 'Note, if you like — kept with the mark',
  noteAskPlaceholder: 'What is wrong with it?',
  notePlaceholder: 'e.g. the pool is under its winter cover',
  takeBack: 'Take the mark back',

  cutBackPrompt: 'Something wrong? Say what: the photo’s number, the second, what you heard',
  backWithNote: 'Back in To review with your note',
  inCommunity: (n: number) => `${n} in the community`,
  closeFilm: 'Close the film',
  watch: '▶ Watch',
  sendBackDots: 'Send back…',
  changePhotos: 'Change photos or order',
  changeStays: 'This film stays on show until the new one is passed.',
  changeStop: 'Leave as it is',
  changeSwap: (n: number) => `Replace ${n}, then To review`,
  changeOrder: 'To review in this order',
  changedOrder: 'Back in To review, in your order',
  changedSwap: (n: number) => `${n} being replaced · it comes back to To review`,
  tryAgain: 'Try again',
  reviewThis: 'Review this board',

  queueBack: '← Queue',
  needPhotosBack: '← Need photos',
  onShowSinceLower: (at: string) => `on show since ${at}`,
  onShowLower: 'on show',
  cameInLower: (at: string) => `came in ${at}`,
  areaCutDone: 'Cut. On no card in the app yet.',
  onShowDone: 'On show.',
  cutPlaceholder: 'Something wrong? Say what: the shot, the second, what you heard',
  sendWithNote: 'Send back with this note',
  cutBackNote:
    'The same shots come back as a new board with your note on top, so the photos it is about can be marked. This film stays on show until the new one is ready.',
  itsPhotos: 'Its photos, in order, and the lines',
  cutStale: 'The film was planned again since it was cut, so its lines are not kept here.',
  where: {
    fixing:
      'Being changed on the Mac mini as you asked: photos replaced, or lines written again. The board comes back under “To review”.',
    rendering: 'Passed. Rendering on the Mac mini; the film goes on show when it is ready.',
    live: 'Going on show.',
    show: 'On show.',
    closed: 'A newer board of this place replaced this one.',
  } as Record<string, string>,
  waitingDefault: 'Waiting for photos of the community.',

  lookAtPhotos: 'Look at the photos and their order. The lines rarely need a second look.',
  unmarkedStay: 'Shots you do not mark stay exactly as they are. Only marked shots are replaced.',
  tapToUndo: 'tap to undo',
  markWhen: 'Mark a photo when it is',
  takenBy: (who: string, name: string) => `${who} is reviewing ${name}.`,
  someoneElse: 'Someone else',
  backToQueue: 'Back to the queue',
  linesN: (n: number) => `${n} lines`,
  sinceLastLook: 'since the last look',
  goneN: (n: number) => `, ${n} gone`,
  onlyNewOnes: 'only the new ones',
  staleBoard:
    'The film was planned again since this board was opened, so it no longer shows the film. Leave it; a new board comes with the new plan.',
  nMarked: (n: number) => `${n} marked`,
  noneMarked: 'none marked',
  tapToMark: 'tap a photo to mark it',
  leave: 'Leave for someone else',
  sendBackShots: (k: number) => `Send back ${k} shot${k > 1 ? 's' : ''}`,
  passRender: 'Pass — render',
};

export type ReviewWords = typeof EN;

/** "12月24日 19:12", in the console's Eastern time, as `stamp` is. */
const STAMP_ZH = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function agoZh(iso: string, now: number): string {
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} 小时前` : `${Math.round(h / 24)} 天前`;
}

/** The words the server puts on a shot, in Chinese; anything else as it came. */
const TERMS_ZH: Record<string, string> = {
  'In community': '社区内',
  Shops: '商店',
  Nearby: '附近',
  'Street View': '街景',
  'Community site': '社区网站',
  'School site': '学校网站',
  'City site': '城市网站',
  Uploaded: '上传的',
  'Map pin removed': '地图标记已去掉',
  'Map pin NOT removed': '地图标记没去掉',
  'Overlaid words removed': '叠加文字已去掉',
  'Overlaid words NOT removed': '叠加文字没去掉',
};

/** Every reason in Chinese, and what it covers; the labels before phase1269 too. */
const REASONS_ZH: Record<string, string> = {
  'Something in the way': '有东西挡着',
  'Mostly road or parking lot': '大半是马路或停车场',
  'Tells a buyer nothing': '对买家没有信息',
  'Sign, not the place': '只拍到牌子',
  Blurry: '模糊',
  'Words or pins on it': '上面有字或标记',
  'People close up': '人离得太近',
  'Close-up or goods': '特写或商品',
  'A single home': '单栋房子',
  'Other: the photo': '其他（照片本身）',
  'Not this place': '不是这个地方',
  'Not what the line says': '和旁白对不上',
  'Same scene twice': '同一个画面两次',
  'One too many of these': '这类已经太多',
  'Other: not for this film': '其他（不适合这部）',
  Other: '其他',
};
const HINTS_ZH: Partial<Record<MarkReason, string>> = {
  'Something in the way': '前面挡着栅栏、球网、栏杆、车或车窗',
  'Mostly road or parking lot': '地方本身很小，在柏油路后面',
  'Tells a buyer nothing': '空草地、裸土、只有树顶、盖着的泳池',
  'Sign, not the place': '牌子、标志或记分牌占满画面',
  Blurry: '发虚、太暗、发灰，或小图放大',
  'Words or pins on it': 'logo、水印、日期、画上去的圈',
  'People close up': '正脸或摆拍；动物当主角',
  'Close-up or goods': '一样东西、一排货架、手机随手拍的菜',
  'A single home': '一栋房子、它的院子，或室内',
  'Not this place': '别的学校、店或城市，名字挂错了',
  'Not what the line says': '这句旁白说的是别的东西',
  'Same scene twice': '和这部片里另一个镜头一样',
  'One too many of these': '又一张房屋航拍；片子里已经够了',
};

const CHECKLIST_ZH = [
  '拍的是牌子、标志或记分牌，不是地方本身',
  '模糊，或小图被放大',
  '图上有字、logo、电话或地图标记',
  '人近到能认出来',
  '不是这个地方：别的店、别的城市',
  '一样东西的特写，或店门外摆的商品',
  '隔着球网、栅栏，或被车挡着',
  '大半是马路或停车场，地方本身很小',
  '对买家没有信息：空草地、裸土、只有树顶',
  '同一个画面在一部片里出现两次',
  '画面和这句旁白说的不是一回事',
  '社区片：单栋房子或室内，或开头就是房子',
] as const;

const BASIC_KINDS_ZH: Record<string, string> = {
  entrance: '大门',
  overview: '俯瞰',
  clubhouse: '会所',
  pool: '泳池',
  golf: '高尔夫',
  water: '水边',
  courts: '球场',
  playground: '游乐场',
  green: '绿地',
  street: '街道',
};

const ZH: ReviewWords = {
  levels: {
    area: { one: '都会区', many: '都会区' },
    city: { one: '城市', many: '城市' },
    community: { one: '社区', many: '社区' },
  },
  stamp: (iso) => STAMP_ZH.format(new Date(iso)),
  ago: agoZh,
  term: (s) => TERMS_ZH[s] ?? s,
  reason: (r) => REASONS_ZH[r] ?? r,
  hint: (r) => HINTS_ZH[r],
  markLabel: (mark: Mark) => {
    if (mark.reason === MARK_REASON.bad) return mark.note ?? '照片不好';
    if (mark.reason === MARK_REASON.off) return mark.note ?? '不适合这部';
    return REASONS_ZH[mark.reason] ?? mark.reason;
  },
  checklist: CHECKLIST_ZH,
  noOwnFootage: '没有社区自己的素材',
  someone: '有人',
  failed: '失败',
  stopped: (e) => `停了：${e}`,
  reviewing: (who) => `${who} 正在审`,

  queues: {
    make: {
      title: '待生产',
      hint: '所有要拍的地方和各自的进度。上面的数字是已调研、还没出 board 的 community。',
    },
    review: { title: '待审核', hint: '轮到你了。点出不对的照片，然后通过或退回。' },
    fixing: {
      title: '替换中',
      hint: '不用做什么。Mac 正在替换退回的照片，换完回到「待审核」。',
    },
    rendering: { title: '渲染中', hint: '不用做什么。Mac 正在做片子，做好就上线。' },
    show: {
      title: '已上线',
      hint: '所有上线的地方，视频和基本卡都算。视频可以看片、改照片或顺序，也可以写明问题退回。',
    },
    waiting: {
      title: '缺照片',
      hint: '先放着：社区里的照片太少，或某个镜头没有更好的照片可换。点开看原因；你觉得能通过就重新审核。',
    },
  },

  shownKinds: { video: '视频', basic: '基本' },
  basicHint:
    '还没有视频的地方，和它们的照片。标着「封面」的那张是大家看到的，卡片和 Explore 页都用它；其余的都留在这里，不会显示。点另一张照片，就换它当封面。「拿下」是给不该用的照片。',
  basicCover: '封面',
  basicMakeCover: '设为封面',
  basicTakeOff: '拿下',
  basicPutBack: '放回',
  basicOut: '已拿下',
  basicKind: (k) => BASIC_KINDS_ZH[k] ?? k,

  promptChange: (r) => r.zh,
  noVersion: '没有版本',
  olderVersion: '旧版',
  promptAsked: '用的 prompt',
  ownSite: '社区自己的网站：',
  noOwnSite: '没找到社区自己的网站',
  filmPlaces: '片子用的地方',
  pagePlaces: '周边的地方（放在社区页上）',
  fartherPlaces: '更远一点：它在什么位置',
  kindsSkipped: '没放的种类和原因',

  activityHint: '这周谁审了什么。',
  activity: '记录',
  all: (n) => `全部 ${n}`,
  newestFirst: '最新在前 ⇅',
  oldestFirst: '最早在前 ⇅',
  list: '列表',
  cards: '卡片',
  previous: '← 上一页',
  next: '下一页 →',
  pageOf: (page, pages, total) => `第 ${page}/${pages} 页 · 共 ${total} 个`,
  city: '城市',
  everyCity: '所有城市',
  findByName: '按名字找',

  youReviewing: '你正在审',
  replacing: '正在替换退回的镜头',
  passedOnMac: (who) => `${who} 已通过 · Mac mini 上渲染中`,
  goingOnShow: '正在上线…',
  shownBy: (who, ago) => `${who} 上线 · ${ago}`,
  shots: (n) => `${n} 个镜头`,
  boardV: (v) => `第 ${v} 版`,
  nNew: (n) => `${n} 张新的`,
  cameInAgo: (at, ago) => `${at} 进来 · ${ago}`,
  thisWeek: '本周',
  boardsPassed: '通过',
  sentBack: '退回',
  putOnShow: '上线',
  nothingThisWeek: '这周还没有审核。',
  did: (did, shots) =>
    did === 'passed' ? '通过了' : did === 'shown' ? '上线了' : `退回了 ${shots} 个镜头`,
  whySentBack: '退回原因 · 本周',
  noneYet: '还没有。',
  reasonsBecomeRules: '反复出现的原因会写成流程里的规则，同类照片就不会再送来审核。',
  nothingHere: '现在这里没有。',
  stoppedPlaces: (n) => `还没出 board，没有社区自己的照片 · ${n}`,
  stoppedNote: '网上和 FMLS 房源里都没找到社区本身的照片，所以没有选镜头。有了照片再做。',
  noFootageFilms: (n) => `没有社区自己素材的片子 · ${n}`,
  noFootageNote: '用周边的地方拍的。等社区本身的照片来了（经纪人的 Spotlight、实拍），再重新做。',
  since: (d) => `自 ${d}`,

  shownTime: (area, at, ago, who) =>
    `${area ? '已剪好，还没有卡片，' : '上线于'} ${at}（${ago}）${who ? ` · ${who}` : ''}`,
  passedTime: (at, ago, who) => `通过于 ${at}（${ago}）${who ? ` · ${who}` : ''}`,
  cameInTime: (at, ago) => `${at} 进来（${ago}）`,

  keyBad: '点一下：照片不好，所有片子都不用',
  keyOff: '点两下：照片好，但不适合这部',
  keyClear: '点三下：清除',
  keyWhy: '标记后点照片上的标签选原因',
  keyMove:
    '拖动照片可以换位置，拖到哪句台词的照片旁边就归哪句（城市片一句最多 4 张）；点照片上的箭头设为第一张',
  opener: '开场',
  groups: {
    own: '社区自己',
    schools: '学校',
    outdoors: '公园和户外',
    eat: '餐饮',
    do: '玩和活动',
    shop: '购物和日常',
    around: '交通和实用',
    about: '概况',
    homes: '住房',
    commute: '通勤',
    life: '生活',
    where: '住在哪里',
    budget: '预算',
    costs: '生活成本',
  },
  putFirst: '设为第一张',
  moved: '你改了顺序。台词没有变，还跟着各自的照片。',
  openingMoved: '现在开场换成了另一句台词。',
  betterTold: '建议重写台词。',
  cardsLeft: (cards) => `照片不够放，片子里不会出现这张数字卡片：${cards.join('；')}。`,
  tellAgain: '按这个顺序重写台词',
  tellAgainHint: '大约两分钟。写好会先回到「待审核」给你看，不会直接渲染。',
  orderBack: '恢复原来的顺序',
  tellingAgain: '正在重写台词 · 写好会回到「待审核」',
  nMoved: (n) => `${n} 部改了顺序`,
  confirmMoved: (n) => `其中 ${n} 部按你改的顺序。`,
  sentBackToReplace: (n) => `已退回 · 换 ${n} 张`,
  passedLook: '已通过 · 渲染中，只供查看',
  passedShow: '已通过 · 渲染后上线',
  passedSwap: (n) => `已通过 · 有 ${n} 张在别处拒绝过，先换掉`,
  lookingForMore: '已让它去找更多照片',
  confirmPass: (n) => `通过 ${n} 部：渲染后上线。`,
  confirmArea: '都会区的片子只渲染：App 里还没有放它的地方。',
  confirmSendBack: (n, photos) => `退回 ${n} 部：换掉 ${photos} 张照片。`,
  photos: (n) => `${n} 张照片`,
  nBad: (n) => `${n} 张不好`,
  nOff: (n) => `${n} 张不适合这部`,
  pageDone: '这一页审完了。',
  sending: '正在发送…',
  passN: (n) => `通过 ${n}`,
  sendBackN: (n) => `退回 ${n}`,
  loading: '加载中…',
  nextPage: '下一页',
  aboutSeconds: (s) => `约 ${s} 秒`,
  nobodyLooked: (n) => `${n} 张没人看过`,
  onlyTheNew: (n) => `只看 ${n} 张新的`,
  showAll: (n) => `显示全部 ${n} 张`,
  tooFewAsk: '社区里的照片太少？Percho 会再找一次；找不到的话，片子就等有人补照片。',
  tooFew: '照片太少',
  pass: '通过',
  stale: '这块板打开之后片子重新编排过了。先别动它，新的编排会带来新的板。',
  photoAria: (n, label) => `照片 ${n}${label ? `，${label}` : ''}`,
  isNew: '新',
  whyAria: (n) => `照片 ${n} 的原因`,
  largeAria: (n) => `放大照片 ${n}`,
  largeTitle: '放大，选原因',

  shotAria: (n) => `镜头 ${n}`,
  nOf: (n, last) => `${n} / ${last}`,
  close: '关闭',
  noName: '没有名字',
  aiMotion: 'AI 动效',

  factsPerk: '加分项',
  factsKnow: '值得知道',
  factsHeadsUp: '要留意',
  factsOnPage: 'Facts · 现在就在社区页面上',
  factsToCome: 'Facts（research 原话）· 通过后改成白话，放上社区页面',
  factsKept: 'Facts · 已存下，还没有放到任何页面',
  factsNone: '这个地方没有找到 facts。',
  factsTap: '点一条就是不要它',
  factsOut: '不要',
  factsFromNotes: '来自 research 笔记',
  nFactsOut: (n) => `不要 ${n} 条 facts`,
  confirmFacts: (n) => `不要 ${n} 条 facts：从社区页面拿掉，以后也不会再放回来。`,
  takeFactsOff: (n) => `从页面拿掉 ${n} 条`,
  confirmFactsKept: (n) => `不要 ${n} 条 facts：以后做页面时不放，也不会再放回来。`,
  leaveFactsOut: (n) => `不要这 ${n} 条`,

  badPhoto: '照片不好',
  badSays: '所有片子都不用',
  goodPhoto: '照片好，但不适合这部',
  goodSays: '别的片子还能用',
  somethingElse: '其他…',
  noteAsk: '写一下哪里不对，然后按回车',
  noteLabel: '备注（可不写），会和标记一起存下',
  noteAskPlaceholder: '哪里不对？',
  notePlaceholder: '比如：泳池盖着冬天的罩子',
  takeBack: '取消标记',

  cutBackPrompt: '哪里不对？写清楚：第几张照片、第几秒、听到了什么',
  backWithNote: '已带着你的备注回到「待审核」',
  inCommunity: (n) => `社区内 ${n} 张`,
  closeFilm: '关掉片子',
  watch: '▶ 看片',
  sendBackDots: '退回…',
  changePhotos: '改照片或顺序',
  changeStays: '新片通过之前，现在这部一直在线上。',
  changeStop: '不改了',
  changeSwap: (n) => `换掉 ${n} 张，回到待审核`,
  changeOrder: '按这个顺序回到待审核',
  changedOrder: '已按你的顺序回到「待审核」',
  changedSwap: (n) => `正在换 ${n} 张 · 换好回到「待审核」`,
  tryAgain: '再试一次',
  reviewThis: '重新审核',

  queueBack: '← 队列',
  needPhotosBack: '← 缺照片',
  onShowSinceLower: (at) => `上线于 ${at}`,
  onShowLower: '已上线',
  cameInLower: (at) => `${at} 进来`,
  areaCutDone: '已剪好。App 里还没有它的卡片。',
  onShowDone: '已上线。',
  cutPlaceholder: '哪里不对？写清楚：哪个镜头、第几秒、听到了什么',
  sendWithNote: '带着备注退回',
  cutBackNote:
    '同样的镜头会作为一块新板回来，你的备注在最上面，方便标出它说的照片。新片做好之前，这部片继续在线上。',
  itsPhotos: '照片顺序和旁白',
  cutStale: '剪完之后片子重新编排过，所以这里没有保留它的旁白。',
  where: {
    fixing: 'Mac mini 正在按你的要求改：换照片，或重写台词。改完回到「待审核」。',
    rendering: '已通过。Mac mini 正在渲染，做好就上线。',
    live: '正在上线。',
    show: '已上线。',
    closed: '这个地方有了更新的板，这块已被替换。',
  },
  waitingDefault: '在等社区本身的照片。',

  lookAtPhotos: '看照片和顺序就好，旁白很少需要再看。',
  unmarkedStay: '没标记的镜头原样保留，只换标记了的。',
  tapToUndo: '点一下取消',
  markWhen: '这些情况要标记',
  takenBy: (who, name) => `${who} 正在审 ${name}。`,
  someoneElse: '别人',
  backToQueue: '回到队列',
  linesN: (n) => `${n} 句旁白`,
  sinceLastLook: '是上次看过之后新加的',
  goneN: (n) => `，去掉了 ${n} 张`,
  onlyNewOnes: '只看新的',
  staleBoard:
    '这块板打开之后片子重新编排过了，它已经不是现在的片子。先别动它，新的编排会带来新的板。',
  nMarked: (n) => `标记了 ${n} 个`,
  noneMarked: '还没标记',
  tapToMark: '点照片来标记',
  leave: '留给别人审',
  sendBackShots: (k) => `退回 ${k} 个镜头`,
  passRender: '通过 — 渲染',
};

export const wordsOf = (lang: ReviewLang): ReviewWords => (lang === 'zh' ? ZH : EN);

/** The language a request asks for: the reviewer's choice, else Chinese where the browser puts it first. */
export function langOf(cookie: string | undefined, acceptLanguage: string | null): ReviewLang {
  if (cookie === 'zh' || cookie === 'en') return cookie;
  return /^\s*zh\b/i.test(acceptLanguage ?? '') ? 'zh' : 'en';
}

/** Which kind a reason is, for the reader's colour: shared by both languages. */
export const isBad = isPhotoProblem;
