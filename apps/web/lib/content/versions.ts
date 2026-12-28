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
 * EVERY TRACK BEGINS AT 1 WITH WHAT IT ASKED ON 2026-12-28 (phase1390). Owner:
 * 「所有版本都变成v1 都是在正式推广前」. The numbers before it — a retelling was at
 * 9, a told script at 10 — counted drafts made before anybody was invited in;
 * what was made by one of them stands on 0, "older" on /review, and its number
 * then is kept on its stamp (`was`). Their history is
 * `docs/pipelines/versions-before-launch.md`. The next change that makes a
 * part come out otherwise is version 2.
 *
 * A VERSION is a change that makes the part come out otherwise (phase1315).
 * Owner 2026-12-26, of five rows in the research's history that only changed
 * how the facts were asked inside its prompt: 「这些都是关于facts的 不是关于
 * research本身 对research来讲是同一个版本？」. A wording that asks the same of
 * the part — a rule also held where the part is read, a call split in two,
 * something moved to a step of its own — is kept under the version it belongs
 * to (`same`) and is no number of its own. So a place below a track's newest
 * version is, always, a place whose part would come out otherwise today.
 *
 * Every prompt a step asks with has its track (phase1310). The test reads
 * every file that sends one and fails on a file no track is named for
 * (`ASKS` there): a step that begins to ask gets a track here, a builder the
 * test can import, and a sample in `ASKED_TODAY`.
 */
import { RESEARCH_VERSIONS } from '@/lib/ai/research-versions';

/** A later wording of a version: the part it asks for is the same. */
export interface Wording {
  /** The key of its prompt, where it is known. */
  key?: string;
  since: string;
  en: string;
  zh: string;
}

export interface Version {
  v: number;
  /** The key of its prompt (`wordingKey`, versions.test.ts). A prompt track's newest has one; older ones where it is known. */
  key?: string;
  /** When it began, UTC: a day, or a day and a time when two fell on one day. */
  since: string;
  /** What changed from the one before, as /review says it. */
  en: string;
  zh: string;
  /** Its later wordings, oldest first. The newest of them is the prompt as it is asked today. */
  same?: readonly Wording[];
}

export interface Track {
  kind: 'prompt' | 'rules';
  /** What it is a version of, as /review names it. */
  en: string;
  zh: string;
  /**
   * Its version 1 is the ask as it was when versions began to be kept
   * (phase1310), and nothing says that what was made before it was asked for
   * otherwise: a place on 0 of this track is not behind.
   */
  asFound?: true;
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
  // A community's facts: the ask, and the check that holds each fact against
  // its page, are one making and one track. Owner 2026-12-27, of the ask he
  // ordered every place asked again by: 「这是正式上线的第一版」, 「把这个facts的
  // prompt 的版本作为v1」. The five ways they were made before it — inside the
  // research, put in plain words, by a list of seven, asked alone, with the age
  // rule — were drafts and are numbered no more: a place whose facts are of one
  // of them stands on 0, before the first (`20261227064500`). How they were
  // asked for and how they were put in plain words had been one track since
  // phase1315 (「facts怎么问 和白话改写本质一回事 应该合并一起 然后track版本」).
  facts: {
    kind: 'prompt',
    en: 'Facts: how they are asked for and checked',
    zh: 'Facts：怎么问、怎么复查',
    versions: [
      {
        v: 1,
        key: '10a8bba',
        since: '2026-12-27T06:45',
        en: 'The first for production. What a buyer would only learn after six months there: the kind of place decides what is looked for first; four questions (is it mine to use, what a day runs into, what changes in three years, what one can do only here); a fact is written only if it is a surprise, a delight, a dealbreaker, daily or money. Eight a side are asked for, a page prints five. Each fact is then held against its page. A place asked again keeps its newest answer alone.',
        zh: '正式上线的第一版。问「住了半年才会发现什么」：先分小区类型，每类先找它特有的；四个必问（看着有的能不能用、每天会碰到什么、三年后还是不是这样、只有这里才有的体验）；每条要算得上意外、心动、劝退、日常或花钱之一才写。每边问 8 条，页面显示 5 条。问完逐条对着出处复查。重问一个小区，只留最新这一次的。',
        // What a page takes of an answer (`cleanOwnLines`), not what is asked: the
        // thirteen facts it had kept off were put on their pages the same day.
        same: [
          {
            since: '2026-12-27T08:35',
            en: 'A line that comes back a word over its 44 characters is printed all the same, up to 56; how often a bus comes, or a road slow at rush hour, is not a drive time. Nothing in the ask changed.',
            zh: '一行比 44 个字符多出一两个词照样显示，最多 56；「公交多久一班」「高峰期这条路慢」不算开车时间。问法没变。',
          },
          {
            since: '2026-12-27T08:50',
            en: 'A page prints every fact kept of a side, eight at most, where it printed the first five. Nothing in the ask changed.',
            zh: '页面把每边留下的 Facts 全部显示（最多 8 条），以前只显示前 5 条。问法没变。',
          },
        ],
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
        key: '851a7a6',
        since: '2026-12-27T07:30',
        en: 'What a buyer could do there, starting with a verb; written from everything on file about the place and read by a second call; no sentence where nothing is known. Not a school’s: its sentence never says whose school it is.',
        zh: '写买家在那里能做什么，动词开头；依据库里关于这个地方的所有记录来写，再由第二次调用核对；什么都不知道的就不写。学校不写，也不说归谁上。',
      },
    ],
  },
  'place.facts': {
    kind: 'prompt',
    en: 'Place facts: what is found out about a new film’s places, and the check of each',
    zh: '地点资料：查新片里每个地方的事实，并逐条核对',
    versions: [
      {
        v: 1,
        key: '229717e',
        since: '2026-12-28T06:34',
        en: 'Two or three facts a place, each with the page it came from and its kind (history, an event, a use, a record), then a second run that holds every one against its page. Not who owns, founded or cooks at a place, nor what a shop was before; no floor plans or permits; what a plan proposed is not a fact.',
        zh: '每个地方两三条事实，都带出处和类型（历史、活动、用途、记录），再跑一遍逐条对照原页面。不查谁开的、谁掌勺、店铺以前是什么；不要户型和许可证；规划里提出的东西不算事实。',
      },
    ],
  },
  // phase1159 (2026-12-23) moved the script's house rules into a function the
  // retelling shares; nothing it asks changed, so that is no version.
  'lines.told': {
    kind: 'prompt',
    en: 'A new film’s lines: the script, written before the pictures are laid under it',
    zh: '新片台词：先写稿，再把图铺在词下面',
    versions: [
      {
        v: 1,
        key: 'a05137d',
        since: '2026-12-28T06:34',
        en: 'One short prompt for six ways of telling. Written from the community’s Facts, each line naming the ones it rests on; opens and ends on something good, two lines of a catch at most, beside the good thing it belongs to. The place itself leads. Where it sits is said once, early, for a community whose research says it. Nobody else’s story: not who owns, founded or cooks at a place. Ninety seconds at most.',
        zh: '六种讲法共用一个短 prompt。按社区的 Facts 来写，每句记下用了哪几条；开头和结尾落在好的上，带缺点的最多两句，跟在它所属的好东西后面。社区自己是主角；调研里有「在哪」的，开头说一次。不讲别人的故事：谁开的、谁创办、谁掌勺都不讲。最长 90 秒。',
      },
    ],
  },
  'lines.retell': {
    kind: 'prompt',
    en: 'Told again: new lines over a film’s own photographs',
    zh: '重讲台词：照片不动，词重写',
    versions: [
      {
        v: 1,
        key: '54c93d5',
        since: '2026-12-28T06:34',
        en: 'A film on show told again by the new film’s rules, over the photographs it has: put together by kind, the first one staying first, the schools in one place. Written from the community’s Facts and what was found out when the film was made; nothing is searched for. How far the cities around are, and the county, are facts the writer may use to place it.',
        zh: '在线的片子照新片的规则重讲，照片不换：按类别放到一起，第一张不动，学校集中讲。依据社区的 Facts 和拍片时查到的资料，不再上网查。离周围城市多远、在哪个县，作为事实给写手，用不用由它定。',
      },
    ],
  },
  'lines.where': {
    kind: 'prompt',
    en: 'The first line of a film on show, said again with where its community sits',
    zh: '在线片子的第一句：补上小区在哪',
    versions: [
      {
        v: 1,
        key: '0db5981',
        since: '2026-12-27T11:13',
        en: 'One line of a film written again, every other line and every photograph kept: its county and the one or two cities that place it, by which way they lie, read off coordinates and city limits, never from memory. No downtown, no minutes, nothing on who lives there; a line that names what the map did not give is not said.',
        zh: '只重写片子的第一句，其余台词和照片都不动：加上在哪个县、挨着哪一两个城市，材料按坐标和市界算，不靠模型记忆。不说"市中心"、不说分钟、不说住的是什么人；出现地图没给的地名就不采用。',
      },
    ],
  },
  'lines.narration': {
    kind: 'prompt',
    en: 'Lines over a film already cut: a line a section',
    zh: '给已经排好的片子配词：每段一句',
    asFound: true,
    versions: [
      {
        v: 1,
        key: 'ddfd9b3',
        since: '2026-12-22T09:36',
        en: 'One line for each section of a film already cut, from what is known of each place; what the place is known for said early; no ratings, distances rationed, a school told as a place.',
        zh: '片子排好后每段写一句，只用每个地方已知的事实；先说这个地方因什么出名；不提评分，少说距离，学校只当作地方来讲。',
      },
    ],
  },
  'lines.without': {
    kind: 'prompt',
    en: 'A line said again without a place taken out of the film',
    zh: '片中拿掉一个地方后，把那句词重说一遍',
    asFound: true,
    versions: [
      {
        v: 1,
        key: 'd391b92',
        since: '2026-12-03T04:39',
        en: 'The line without the place no longer shown, changed as little as possible.',
        zh: '去掉不再出现的地方，其余尽量不改。',
      },
    ],
  },
  'plan.rules': {
    kind: 'rules',
    en: 'Board rules: which pictures, in what order',
    zh: '编排规则：选哪些图、什么顺序',
    versions: [
      {
        v: 1,
        since: '2026-12-24T22:54',
        en: 'The lines are written first and the pictures laid under them: three pictures of a place at most, one every three or four seconds, ninety seconds the only limit on length.',
        zh: '先写词，再把图铺在词下面：每个地方最多 3 张，三四秒一张，长度只有 90 秒这一个上限。',
      },
    ],
  },

  // ── every level ───────────────────────────────────────────────────────────
  tag: {
    kind: 'prompt',
    en: 'Photo reading as a photo comes in: usable or not, how good, where its subject is',
    zh: '入库读图：能不能用、多好、主体在哪',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '88eb863',
        since: '2026-12-25T04:28',
        en: 'A picture worth showing, the subject’s box, map pins, words stamped on, upright.',
        zh: '值不值得放、主体框、地图图钉、后加的文字、是否正放。',
      },
    ],
  },
  curate: {
    kind: 'prompt',
    en: 'Photo reading as a photo reaches a film: opener or closer, people, signs, pairs',
    zh: '入片读图：适合开场还是收尾、有没有人、招牌、远近配对',
    // Its number here is not the one a kept reading carries (`curator.ts`, `poi_photos.curator_version`):
    // that one says which readings may be used again, and moving it would have every photograph read anew, paid.
    versions: [
      {
        v: 1,
        key: '4fba7fc',
        since: '2026-08-17',
        en: 'Whether a photo opens or closes a film, whether people are in it, what its signs say, words stamped onto it, and which photos pair near and far.',
        zh: '一张照片适合开场还是收尾、有没有人、招牌写什么、有没有后加的字、哪些能远近配对。',
      },
    ],
  },

  scenes: {
    kind: 'prompt',
    en: 'One scene kept once: a place’s photographs grouped by what they show',
    zh: '同景归并：把一个地方的照片按画面分组',
    asFound: true,
    versions: [
      {
        v: 1,
        key: 'a716f1e',
        since: '2026-12-25T19:29',
        en: 'Every place’s photographs in one ask, grouped by the scene they show, from their descriptions.',
        zh: '所有地方的照片一次问完，按描述把同一画面的归成一组。',
      },
    ],
  },
  translation: {
    kind: 'prompt',
    en: 'The four other languages: a film’s subtitles and a page’s lines',
    zh: '另外四种语言：字幕和页面文字',
    asFound: true,
    versions: [
      {
        v: 1,
        key: 'a24d5c7',
        since: '2026-12-24T06:34',
        en: 'A film’s subtitles written from the narrator’s whole script, a language at a time, told how many rows there is room for; a page’s lines kept about as long as the English; names left in English.',
        zh: '字幕按整段旁白来写，一次一种语言，并告知最多几行；页面文字和英文差不多长；人名地名保留英文。',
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
        key: '0e90c18',
        since: '2026-12-11T01:41',
        en: 'One question for the whole city: its highlights, each with what the camera should show, and how its film is told — the hook, the spine, the tone and an opening no other city’s film has.',
        zh: '整座城市一个问题：亮点和每个亮点该拍什么，以及片子怎么讲——钩子、主线、语气、和别的城市不重样的开场。',
      },
    ],
  },
  'city.known': {
    kind: 'prompt',
    en: 'Known places: the ones people know a city for, on its page',
    zh: '有名的地方：城市页面上，大家都知道的',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '5d7c263',
        since: '2026-12-10',
        en: 'The places inside the city someone living there would name.',
        zh: '城里住户会说出名字的地方。',
      },
    ],
  },
  // A city's facts begin with the ask the owner settled on 2026-12-28 (phase1384:
  // 「好 这个记为v1」). The ask of 2026-12-25 before it — eight things the next
  // city over does not have, five a side, put in plain words by two more runs
  // (key 2f6b914) — was a draft he refused (「太细枝末节 对moving无关痛痒」) and
  // is numbered no more: the three cities asked by it stand on 0, before the
  // first (`20261228060000`), as a community's drafts do.
  'city.facts': {
    kind: 'prompt',
    en: 'A city’s facts: how they are asked for and checked',
    zh: '城市 Facts：怎么问、怎么复查',
    versions: [
      {
        v: 1,
        key: '6459af5',
        since: '2026-12-28T06:15',
        en: 'The first for production. What a mover would only learn after six months there, held against the two to four cities beside it, which the ask names first. Nine questions: where life happens, which part of the city to look in (never one subdivision), the lines that cut it, what owning costs against next door, an ordinary week, what one can do here only, three years on, the schools in public figures and in how they work (no word of ours for how good, never which part goes to which school), and where the work is (the large employers by name and number, the industries, how many jobs). A fact is written only if it is a surprise, a delight, a dealbreaker, weekly or money, and does not read as well with the next city’s name in it; chores, small savings, routine rules and one-off disruptions earn none. Eight a side, a school figure and two facts of work where pages give them. Written in plain words by the ask itself; each fact is then held against its page. No crime: the ask writes none. A city asked again keeps its newest answer alone.',
        zh: '正式上线的第一版。问「搬来住半年才会发现什么」，并且对着它先点名的两到四个邻居城市来问。九个问题：生活在哪儿发生、城里哪一片该看（只说到片，不说单个小区）、被什么线分开、比隔壁多花少花什么钱、平常一周碰到什么、这里独有的、三年后会变什么、学校（公开数据加怎么运作，不加好坏的评价，不说哪一片上哪所学校）、工作（大雇主的名字和人数、行业、岗位数）。每条要算得上意外、心动、劝退、日常或花钱之一，而且换上邻居的名字读着不一样才写；安家杂事、小钱、例行规定、一次性施工不写。每边最多 8 条，查得到的话至少一条学校数据、两条工作。由提问直接写成白话，问完逐条对着出处复查。不写治安。重问一个城市，只留最新这一次的。',
      },
    ],
  },
  'city.profile': {
    kind: 'prompt',
    en: 'A city’s own figures: rankings, history, plans and schools looked up, and the page’s opening words',
    zh: '城市底数：查排名、历史、规划和学校，并写页面开头的几句',
    versions: [
      {
        v: 1,
        key: 'c89feba',
        since: '2026-12-25T19:29',
        en: 'Rankings, history, plans, ranked schools and graduation rates, each with its page and the words on it that say so, asked in two calls. A ranking only from a list people have heard of, its newest year.',
        zh: '排名、历史、规划、有排名的学校、毕业率，每条都带出处页面和原文，分两次问。排名只用大家听说过的榜单，取最新一年。',
      },
    ],
  },
  'city.story': {
    kind: 'prompt',
    en: 'A city film’s direction, set before anything is filmed',
    zh: '城市片的方向：开拍前先定',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '907bd68',
        since: '2026-12-10T23:39',
        en: 'What the film is about, its story beat by beat, and the pictures each beat needs, from the city’s research.',
        zh: '根据城市调研，定下片子讲什么、一拍一拍怎么讲、每一拍需要什么画面。',
      },
    ],
  },
  'city.shots': {
    kind: 'prompt',
    en: 'More pictures: where to look for each one the film wants',
    zh: '补图：片子要的每个画面去哪里找',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '82f98b0',
        since: '2026-12-09T21:00',
        en: 'For each picture wanted, one real place to find on the map and a search of Wikimedia Commons.',
        zh: '每个想要的画面，给出一个能在地图上找到的真实地点，和一条 Wikimedia Commons 搜索词。',
      },
    ],
  },
  'city.script': {
    kind: 'prompt',
    en: 'Script: a city film’s lines and the photographs under each',
    zh: '写稿：城市片的台词和每句配的照片',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '1fd5fde',
        since: '2026-12-25T19:55',
        en: 'A film of about a minute fifty told from its places’ photographs, a picture for every nine words or so, three of a place at most, its sections in an order other cities’ films do not use.',
        zh: '约 1 分 50 秒，按各个地方的照片来讲，约 9 个词一张图，每处最多 3 张，章节顺序不和别的城市重样。',
      },
    ],
  },
  'city.cards': {
    kind: 'prompt',
    en: 'Figure cards: a city film’s',
    zh: '数字字卡：城市片用',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '67d4729',
        since: '2026-12-25T19:29',
        en: 'A card for a figure a line says that has none yet, its exact value from the facts.',
        zh: '台词里说到、还没有字卡的数字补一张，数值必须和事实里的一致。',
      },
    ],
  },
  'city.section': {
    kind: 'prompt',
    en: 'One section of a city film written again, the rest kept',
    zh: '城市片只重写一章，其余不动',
    versions: [
      {
        v: 1,
        key: 'b500c2e',
        since: '2026-12-25T18:54',
        en: 'One section rewritten, the others kept word for word; a picture for every nine words or so, three of a place at most.',
        zh: '只重写一章，其余一字不动；约 9 个词一张图，每处最多 3 张。',
      },
    ],
  },
  'city.film.rules': {
    kind: 'rules',
    en: 'Board rules: a city’s script and its pictures',
    zh: '编排规则：城市片的写稿和选图',
    versions: [
      {
        v: 1,
        since: '2026-12-25T19:55',
        en: 'A picture for every nine words or so, three of a place at most, no count of lines; chapter orders that differ between cities; a line with no photo gets a view of the town; no signs or drawings, no opening on a school or a hospital.',
        zh: '约 9 个词一张图，每处最多 3 张，不限句数；各城章节顺序错开；没图的句子配城市全景；不放招牌和图纸，不用学校、医院开场。',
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
        key: 'af54977',
        since: '2026-12-25T01:55',
        en: 'Five chapters a family moving there asks about — where to live, budget, commute, costs, life — with 46 to 54 places that show life; never a list of highways.',
        zh: '搬来的一家人关心的五章：住哪、预算、通勤、花费、生活，配 46–54 个能拍出生活的地方；不罗列高速。',
      },
    ],
  },
  'area.facts': {
    kind: 'prompt',
    en: 'A metro area’s facts: how they are asked for and put in plain words',
    zh: '都会区 Facts：怎么问、怎么改成白话',
    versions: [
      {
        v: 1,
        key: 'ce647fe',
        since: '2026-12-25T22:08',
        en: 'An ask of its own after the research: nine things a family from another state learns in its first year, five a side. In plain words by the community’s two runs, with an area’s examples; left out when true of nearly every large metro area.',
        zh: '在调研之后单独问：外州搬来的一家人第一年才知道的九类事，每边最多 5 条。白话改写沿用 community 的两轮，换成都会区的例子；「几乎每个大都会区都这样」的不放。',
      },
    ],
  },
  'area.script': {
    kind: 'prompt',
    en: 'A metro area film’s script: its lines and the photographs under each',
    zh: '都会区片写稿：台词和每句配的照片',
    versions: [
      {
        v: 1,
        key: '5746560',
        since: '2026-12-25T04:28',
        en: 'Twelve lines of one thought each, 150 to 165 words, the parts of the area told by what it is like there; no more figures in a line than it has photographs.',
        zh: '12 句，每句只说一件事，共 150–165 个词；每个片区说那里是什么样；一句里的数字不多于它的图。',
      },
    ],
  },
  'area.film.rules': {
    kind: 'rules',
    en: 'Board rules: a metro area’s script and its pictures',
    zh: '编排规则：都会区片的写稿和选图',
    versions: [
      {
        v: 1,
        since: '2026-12-25T04:32',
        en: 'The places of its cities’ films are lent to it, good pictures only, each held 3.3 s or more; every figure said gets its card; no sideways photo.',
        zh: '借用各城市片里的地方，只用好图，每张至少 3.3 秒；说到的数字都有字卡；不用横倒的照片。',
      },
    ],
  },
} as const satisfies Record<string, Track>;

export type TrackKey = keyof typeof TRACKS;
export const TRACK_KEYS = Object.keys(TRACKS) as TrackKey[];

/** A track's versions, oldest first. PURE. */
export const versionsOf = (track: TrackKey): readonly Version[] => TRACKS[track].versions;

const moment = (since: string) => (since.length === 10 ? `${since}T00:00` : since);

/** The key of a track's prompt as it is asked today: the newest wording of its newest version. PURE. */
export function newestKey(track: TrackKey): string | undefined {
  const last = versionsOf(track).at(-1);
  return last?.same?.at(-1)?.key ?? last?.key;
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
