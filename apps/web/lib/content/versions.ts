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
        since: '2026-12-05',
        en: 'One sentence a resident would say: what it is and what you use it for.',
        zh: '住户会说的一句话：是什么、拿来做什么。',
        same: [
          {
            since: '2026-12-06',
            en: 'A city’s own places are written the same way.',
            zh: '城市自己的地方也这样写。',
          },
          {
            key: 'd2eacad',
            since: '2026-12-24T06:56',
            // Older sentences are cleaned where they are read (`school-note.ts`, phase1226).
            en: 'A school’s sentence never says whose school it is; older ones are cleaned where they are read.',
            zh: '学校那句不说归谁上；旧的句子在读取时清理。',
          },
        ],
      },
      {
        v: 2,
        key: '851a7a6',
        since: '2026-12-27T07:30',
        en: 'What a buyer could do there, starting with a verb; written from everything on file about the place and read by a second call; no sentence where nothing is known. Not a school’s.',
        zh: '写买家在那里能做什么，动词开头；依据库里关于这个地方的所有记录来写，再由第二次调用核对；什么都不知道的就不写。学校不写。',
      },
    ],
  },
  'place.facts': {
    kind: 'prompt',
    en: 'A told film’s material: what is found out about its places, and the check of each fact',
    zh: '讲述式片子的素材：查每个地方的事实，并逐条核对',
    versions: [
      {
        v: 1,
        since: '2026-12-22T20:33',
        en: 'Two or three facts a place, each with the page it came from; a second run checks every one against its page.',
        zh: '每个地方两三条事实，都带出处；再跑一遍，逐条对照原页面。',
      },
      {
        v: 2,
        since: '2026-12-23T00:24',
        en: 'What is asked about the place as a whole follows how the film is told: a community with its own act is asked what the land was, who built it, where its name comes from.',
        zh: '问整个地方什么，跟着片子的讲法走：有自己设施的社区，要问这块地原来是什么、谁建的、名字怎么来的。',
      },
      {
        v: 3,
        since: '2026-12-23T01:59',
        en: 'No floor plans, square feet, bedroom counts or permits.',
        zh: '不要户型、面积、卧室数和许可证这类内容。',
      },
      {
        v: 4,
        since: '2026-12-23T07:21',
        en: 'Each fact says what kind it is: history, people, an event, a use, a record.',
        zh: '每条事实标明类型：历史、人物、活动、用途、记录。',
      },
      {
        v: 5,
        key: '472ad40',
        since: '2026-12-23T17:03',
        en: 'What a plan or a zoning case proposed is not a fact of the place.',
        zh: '规划或分区申请里提出的东西，不算这个地方的事实。',
      },
      {
        v: 6,
        key: '229717e',
        since: '2026-12-28T06:34',
        en: 'Not who owns, founded, runs or cooks at a place, nor what a shop or a restaurant was before; what a place was before only where one can still see it there.',
        zh: '不查谁开的、谁经营、谁掌勺，也不查店铺以前是什么；一个地方以前是什么，只在今天还看得见时才查。',
      },
    ],
  },
  // phase1159 (2026-12-23) moved the script's house rules into a function the
  // retelling shares; nothing it asks changed, so that is no version.
  'lines.told': {
    kind: 'prompt',
    en: 'Lines of a told film: the script, written before the pictures are laid under it',
    zh: '讲述式片子的台词：先写稿，再把图铺在词下面',
    versions: [
      {
        v: 1,
        since: '2026-12-22T20:33',
        en: 'An in-town film told from facts: eight or nine stops, ninety seconds at most.',
        zh: '市区片按查到的事实来讲：八九个停留点，最长 90 秒。',
      },
      {
        v: 2,
        since: '2026-12-23T00:24',
        en: 'A community with its own act is told this way too; what a buyer must come away knowing follows the way it is told.',
        zh: '有自己设施的社区也这样讲；买家看完该知道什么，跟着讲法走。',
      },
      {
        v: 3,
        since: '2026-12-23T07:21',
        en: 'Six ways to tell a film, one chosen for each community; a guide may say how far the nearest school and the groceries are; the writer says what the place turns on.',
        zh: '六种讲法，每个社区选一种；向导式可以说最近的学校和超市有多远；写稿时说出这个地方的核心是什么。',
      },
      {
        v: 4,
        since: '2026-12-23T17:03',
        en: 'A community too new to have a story says it is new: a plan is not a place; nobody who was ill or in need is named; no claim to a picture of the community where there is none.',
        zh: '太新、还没有故事的社区就直说是新的：规划不等于实景；不提生病或有难处的人；没有社区自己的图就不说有。',
      },
      {
        v: 5,
        since: '2026-12-24T16:06',
        en: 'A film of pictures: one every four or five seconds, more stops, a short line where the facts are thin.',
        zh: '以图为主：四五秒一张，停留点更多，事实少的地方用短句。',
      },
      {
        v: 6,
        since: '2026-12-24T17:52',
        en: 'Three pictures of a place at most; no more words than the pictures carry.',
        zh: '每个地方最多 3 张图；词数不超过图能撑住的长度。',
      },
      {
        v: 7,
        key: '0850b27',
        since: '2026-12-24T22:54',
        en: 'No count of stops: the time is the only limit.',
        zh: '不再限制停留点数量：只看时长。',
      },
      {
        v: 8,
        key: '9f6e30a',
        since: '2026-12-27T10:36',
        en: 'Where the community sits is said once, in one sentence of the opening line: the county or the side of town and one or two places by name, the nearest first; miles by road only where we hold the place. No picture of them. For a community whose research has it (research v8); the others are written as before.',
        zh: '片子里说一次小区在哪：开头那句里加一句（哪个县、城的哪一侧，点一两个地名，近的在前；库里有坐标的才给按路程算的英里数），不配远处的画面。只有调研里有这项的小区（调研 v8）才加，其余照旧。',
      },
      {
        v: 9,
        key: '55eb325',
        since: '2026-12-27T11:20',
        en: 'One short prompt for all six tellings. The writer is given the community’s Facts (version 1: every one kept of a side, none that is still to come) and names the facts each line rests on. The film opens and ends on something good; it tells a catch in two lines at most, beside the good thing it belongs to, and leaves the others to the page. The place itself leads, and its own line may run to four or five sentences. About 45 rules where there were about 70: no fixed order of thought and no list every film must cover; a line may take in several stops, and a stop’s pictures may play without words.',
        zh: '六种讲法统一用一个短 prompt。写手拿到这个社区的 Facts（v1：每边留下的全部，还没发生的不给），每句台词记下它用了哪几条。开头和结尾落在好的上；带缺点的最多两句，跟在它所属的好东西后面，其余留给页面。社区自己是主角，讲它的那一句可以有四五句话。规则从约 70 条减到约 45 条：不再规定先讲什么后讲什么，也没有每部必讲的清单；一句话可以讲几个停留点，一个停留点的照片可以不配词。',
      },
      {
        v: 10,
        key: 'a05137d',
        since: '2026-12-28T06:34',
        en: 'Nobody else’s story: who owns, founded or cooks at a place is not told, nor given to the writer; of a shop or a restaurant neither is how it began or what stood there before. The past is told for what is left of it to see or use today. A place with nothing else to say of what one does there is given its own sentence from the page. A line that tells whose place it is is sent back.',
        zh: '不讲别人的故事：谁开的、谁创办、谁掌勺都不讲，也不给写手看；店铺和餐馆怎么起家、以前是什么也不给。过去的事只讲今天还看得见、用得上的部分。一个地方没有别的「能做什么」可讲时，给它页面上自己那句。说到店主的台词退回重写。',
      },
    ],
  },
  'lines.retell': {
    kind: 'prompt',
    en: 'Lines written again over a film’s own photographs',
    zh: '照片不动，重写台词',
    versions: [
      {
        v: 1,
        since: '2026-12-23T01:59',
        en: 'New lines over a film’s own photographs, their order kept.',
        zh: '照片和顺序不变，只重写台词。',
      },
      {
        v: 2,
        since: '2026-12-23T03:34',
        en: 'As long as its photographs carry; an opening that is kept stays word for word.',
        zh: '片长跟着照片走；要保留的开场一字不改。',
      },
      {
        v: 3,
        since: '2026-12-23T07:21',
        en: 'Told one of three ways — a neighbor, a guide, one story; a guide may say how far a place is.',
        zh: '三种讲法选一种：邻居、向导、一个故事；向导式可以说有多远。',
      },
      {
        v: 4,
        since: '2026-12-23T17:03',
        en: 'A community too new to have a story says so: a plan is not a place; nobody who was ill or in need is named.',
        zh: '太新、还没有故事的社区就直说：规划不等于实景；不提生病或有难处的人。',
      },
      {
        v: 5,
        key: '8d52acd',
        since: '2026-12-24T16:06',
        en: 'Schools no picture shows are named in the order a child goes through them.',
        zh: '没有照片的学校，按孩子升学的顺序报出名字。',
      },
      {
        v: 6,
        key: 'fd158f9',
        since: '2026-12-28T03:06',
        en: 'Told from the community’s Facts over the film’s own photographs, by the told film’s prompt (lines.told v9): the good and the not so good, nothing that will not be so in a year. The first line is two sentences at most and says where the place sits, off the map: its county and the nearest city. Where the photographs stand in parts, one kind of place after another, a line keeps to its part, and the schools are told together, those no picture shows among them. Nothing is searched for: a place is told by what was found out when its film was made. With --regroup the same photographs are first put together by kind, the first one staying first. A board of such a film that is sent back has its marked photographs swapped and is told again the same way.',
        zh: '照片不动，按小区的 Facts 重写台词，用的是新片台词那套规则（lines.told v9）：好的和要知道的都讲，一年后不成立的不讲。第一句最多两句话，并且说出小区在哪（按坐标：哪个县、最近的城市）。照片按类别成段的片子，一句台词只管自己那一段；学校放在一起说，没有照片的学校也在那里说。不再上网查：周边地点用拍片时查到的资料。加 --regroup 时先把同一批照片按类别放到一起，第一张不动。这样的片子在审核台被退回时，换掉被标的照片，再按同样办法重写台词。',
      },
      {
        v: 7,
        key: 'e456f62',
        since: '2026-12-28T03:39',
        en: 'Where the place sits is a phrase inside the sentence of the first line that names it, never a sentence of its own; a place outside a city’s limits is said by the side of the city it is on; the first line does not begin “At” or “In” the place.',
        zh: '「在哪」放进第一句里点到小区名字的那句话，不单独成句；在市界外的说在城市哪一边，不说 outside；第一句不以「At/In + 小区名」开头。',
      },
      {
        v: 8,
        key: '6412faa',
        since: '2026-12-28T05:44',
        en: 'Where the place sits is no part of the prompt to itself: how far the centres of the cities round it and of the big city are, and its county, are facts among the community’s own, and the writer is asked only to place it early for a stranger with one or two of them, as it chooses. Every rule and check of v6 and v7 on where is gone.',
        zh: '「在哪」不再是 prompt 里单独的一段：周围几个城市和大城市的 downtown 有多远、在哪个县，只作为小区事实里的几条；只要求开头不久用其中一两条帮外地人定位，怎么说由它定。v6、v7 关于位置的规则和检查全部撤掉。',
        same: [
          {
            since: '2026-12-28T05:57',
            en: 'A line that reads a distance out as a decimal ("one point six miles") is sent back. Nothing in the ask changed.',
            zh: '把距离念成小数的台词（"one point six miles"）退回重写。问法没变。',
          },
        ],
      },
      {
        v: 9,
        key: '54c93d5',
        since: '2026-12-28T06:34',
        en: 'Nobody else’s story, as in a new film (lines.told v10): who owns, founded or cooks at a place is neither given to the writer nor told; the past is told for what is left of it to see or use today; a place with nothing else to say of what one does there is given its own sentence from the page.',
        zh: '不讲别人的故事，和新片一样（lines.told v10）：谁开的、谁创办、谁掌勺不给写手看，也不讲；过去的事只讲今天还看得见、用得上的部分；一个地方没有别的「能做什么」可讲时，给它页面上自己那句。',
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
    versions: [
      {
        v: 1,
        key: 'ddfd9b3',
        since: '2026-12-22T09:36',
        en: 'As asked when versions began: one line for each section of a film already cut, from what is known of each place; what the place is known for said early; no ratings, distances rationed, a school told as a place.',
        zh: '开始记版本时的问法：片子排好后每段写一句，只用每个地方已知的事实；先说这个地方因什么出名；不提评分，少说距离，学校只当作地方来讲。',
      },
    ],
  },
  'lines.without': {
    kind: 'prompt',
    en: 'A line said again without a place taken out of the film',
    zh: '片中拿掉一个地方后，把那句词重说一遍',
    versions: [
      {
        v: 1,
        key: 'd391b92',
        since: '2026-12-03T04:39',
        en: 'As asked when versions began: the line without the place no longer shown, changed as little as possible.',
        zh: '开始记版本时的问法：去掉不再出现的地方，其余尽量不改。',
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
    // The numbers are the curator's (curator.ts): a reading kept under `CURATOR_READS_FROM` or later stands.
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
        same: [
          {
            key: '4fba7fc',
            since: '2026-12-25T21:50',
            en: 'No line of narration is asked for with the reading: nothing spoke it. The readings stand.',
            zh: '读图时不再顺手写一句旁白（没人用）。读图结果不变。',
          },
        ],
      },
    ],
  },

  scenes: {
    kind: 'prompt',
    en: 'One scene kept once: a place’s photographs grouped by what they show',
    zh: '同景归并：把一个地方的照片按画面分组',
    versions: [
      {
        v: 1,
        key: 'a716f1e',
        since: '2026-12-25T19:29',
        en: 'As asked when versions began: every place’s photographs in one ask, grouped by the scene they show, from their descriptions.',
        zh: '开始记版本时的问法：所有地方的照片一次问完，按描述把同一画面的归成一组。',
      },
    ],
  },
  translation: {
    kind: 'prompt',
    en: 'The four other languages: a film’s subtitles and a page’s lines',
    zh: '另外四种语言：字幕和页面文字',
    versions: [
      {
        v: 1,
        key: 'a24d5c7',
        since: '2026-12-24T06:34',
        en: 'As asked when versions began: a film’s subtitles written from the narrator’s whole script, a language at a time, told how many rows there is room for; a page’s lines kept about as long as the English; names left in English.',
        zh: '开始记版本时的问法：字幕按整段旁白来写，一次一种语言，并告知最多几行；页面文字和英文差不多长；人名地名保留英文。',
        same: [
          {
            key: 'f710135',
            since: '2026-12-28T08:10',
            en: 'A board’s lines are put into Chinese too, for the reviewer, before the film is cut. How the app’s own words are asked for did not change.',
            zh: '审核台上的台词也翻成中文给审核的人看，不用等渲染。app 自己的文字怎么翻没有变。',
          },
        ],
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
        // Owner 2026-12-28, having read the 55 cities' answers: 「小改动还算v1」. What the
        // ask writes less of, and who chooses a score's list; the part a page prints
        // is the same.
        same: [
          {
            key: '8c6da8c',
            since: '2026-12-28T07:45',
            en: 'Three things that came back from city after city are written only with what sets this city apart: that most residents work elsewhere, that sidewalks stop somewhere, that a city tax comes on top of the county’s. A count or a share more than five years old is not written. A test score carries its two numbers, the school’s and the state’s, and the code puts it under Trade-off when it is under the state’s and under Good to know otherwise, where the ask had chosen.',
            zh: '三句几乎每个城市都一样的话（多数居民出城上班、人行道到某处就断、市税加在县税上面），只在这个城市有特别之处时才写。五年以上的数字不写。学校分数要带两个数：学校或学区的、州的；放哪一栏由代码定（低于州的放 Trade-off，其余放 Good to know），不再由提问自己选。',
          },
        ],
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
        since: '2026-12-09T08:30',
        en: 'Rankings, history, plans, ranked schools and graduation rates, each with its page and the words on it that say so.',
        zh: '排名、历史、规划、有排名的学校、毕业率，每条都带出处页面和原文。',
        same: [
          {
            since: '2026-12-09T08:53',
            en: 'Asked in two calls, the place and its schools: one answer had run past its limit.',
            zh: '拆成两次问（城市本身、学校）：一次问完答案会被截断。',
          },
        ],
      },
      {
        v: 2,
        key: 'c89feba',
        since: '2026-12-25T19:29',
        en: 'A ranking only from a list people have heard of, never a site that scores towns by itself; one item a list, its newest year.',
        zh: '排名只用大家听说过的榜单，不用自己给城镇打分的网站；每个榜单只取最新一年的一条。',
      },
    ],
  },
  'city.story': {
    kind: 'prompt',
    en: 'A city film’s direction, set before anything is filmed',
    zh: '城市片的方向：开拍前先定',
    versions: [
      {
        v: 1,
        key: '907bd68',
        since: '2026-12-10T23:39',
        en: 'As asked when versions began: what the film is about, its story beat by beat, and the pictures each beat needs, from the city’s research.',
        zh: '开始记版本时的问法：根据城市调研，定下片子讲什么、一拍一拍怎么讲、每一拍需要什么画面。',
      },
    ],
  },
  'city.shots': {
    kind: 'prompt',
    en: 'More pictures: where to look for each one the film wants',
    zh: '补图：片子要的每个画面去哪里找',
    versions: [
      {
        v: 1,
        key: '82f98b0',
        since: '2026-12-09T21:00',
        en: 'As asked when versions began: for each picture wanted, one real place to find on the map and a search of Wikimedia Commons.',
        zh: '开始记版本时的问法：每个想要的画面，给出一个能在地图上找到的真实地点，和一条 Wikimedia Commons 搜索词。',
      },
    ],
  },
  'city.script': {
    kind: 'prompt',
    en: 'A city film’s script: its lines and the photographs under each',
    zh: '城市片写稿：台词和每句配的照片',
    versions: [
      {
        v: 1,
        key: '1fd5fde',
        since: '2026-12-25T19:55',
        en: 'As asked when versions began: a film of about a minute fifty told from its places’ photographs, a picture for every nine words or so, three of a place at most, its sections in an order other cities’ films do not use.',
        zh: '开始记版本时的问法：约 1 分 50 秒，按各个地方的照片来讲，约 9 个词一张图，每处最多 3 张，章节顺序不和别的城市重样。',
      },
    ],
  },
  'city.cards': {
    kind: 'prompt',
    en: 'A city film’s figure cards',
    zh: '城市片的数字字卡',
    versions: [
      {
        v: 1,
        key: '67d4729',
        since: '2026-12-25T19:29',
        en: 'As asked when versions began: a card for a figure a line says that has none yet, its exact value from the facts.',
        zh: '开始记版本时的问法：台词里说到、还没有字卡的数字补一张，数值必须和事实里的一致。',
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
        since: '2026-12-11T17:25',
        en: 'One section rewritten, the other four kept word for word; two photographs a place.',
        zh: '只重写一章，其余四章一字不动；每个地方配 2 张图。',
      },
      {
        v: 2,
        key: 'b500c2e',
        since: '2026-12-25T18:54',
        en: 'The community films’ picture rule: a picture for every nine words or so, three of a place at most.',
        zh: '用 community 的图片规则：约 9 个词一张图，每处最多 3 张。',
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
      {
        v: 3,
        key: '9f74132',
        since: '2026-12-28T10:48',
        en: 'The parts of the area are the spine: each with its four to eight cities, what homes cost there, its job centres, what rail reaches it, its miles from the core and its school districts; no fact with a figure forced on each part. Schools as how they are run and one same measure of the state’s for the large districts beside the state’s figure, never a publisher’s rank or grade. Work first in the commute chapter: how many jobs and their change in a year, the industries, the largest employers by number. Weather first in Life, five facts at least, with what the normals do not say, in long-run figures. A typical home from the Census Bureau, never one sale. The area counted as the Census Bureau counts it; the yearly home tax in dollars. A page for one home or a site that scores places is no source, by code; every fact and school figure is then held against its page, and what a page does not say is not given to the writer.',
        zh: '片区做骨架：每片问齐四到八个主要城市、房价区间、就业中心、轨道、离核心多少英里、学区；不再给每片硬凑一条带数字的事实。学校讲两样：怎么办学，以及州里对各大学区公布的同一个指标加全州数字，不用任何机构的排名或评级。「通勤」一章先讲工作：总岗位数和一年的变化、行业、按人数排的最大雇主。「Life」先讲天气，至少五条，要有平均数说不出来的（闷热、花粉、烟、阴天和天黑、风暴），都用长期数字。典型的房子用人口普查局的数字，不用单笔成交。都会区的范围按人口普查局的算；每年房产税用美元。单套房的页面和打分网站由代码拦掉，不算出处；问完逐条对着出处复查，对不上的不给写稿用。',
      },
    ],
  },
  // A metro area's facts begin with the ask the owner settled on 2026-12-28
  // (phase1399: 「可以」, over `/demos/area-facts-v2` and `-v3`). The ask of
  // 2026-12-25 before it — nine things a family from another state learns in
  // its first year, five a side, put in plain words by two more runs (key
  // ce647fe) — was a draft he refused with the city's (「同样的 需要改进」) and
  // is numbered no more: the two areas asked by it stand on 0, before the
  // first (`20261228083000`), as a city's drafts do.
  'area.facts': {
    kind: 'prompt',
    en: 'A metro area’s facts: how they are asked for and checked',
    zh: '都会区 Facts：怎么问、怎么复查',
    versions: [
      {
        v: 1,
        key: 'f4b7886',
        since: '2026-12-28T08:32',
        en: 'The first for production. For someone in another state deciding two things: whether to move here, and which side of the area to live on. One test: a fact is written only if it could change the decision to move, the budget, or where they look. What everyone there knows is not left out, and every fact stands on its own measure, since we know neither the reader’s home nor their budget. Eight groups, each always answered with two to four facts: weather (up to five, with what the area is known for), costs beyond the price (a rate turned into a sum), work (industries, employers by name and number, jobs and their change), life; then the sides (each fact sets two against each other), homes (how they are built and run), getting about, schools (how they work). A fact that is neither good nor a trade-off is Good to know. What a home is worth and its yearly tax county by county are left to the Census Bureau’s figures, a district’s results to its city’s page; no crime, no chores of moving in. One ask an area, written in plain words by the ask itself; each fact is then held against its page, a sum worked from the page’s rate allowed, a correction that would turn a fact round dropping it. An area asked again keeps its newest answer alone.',
        zh: '正式上线的第一版。读的人在外州，要决定两件事：要不要搬来，搬来住哪一边。只有一条标准：这条信息能不能改变搬不搬、预算、或看房范围。本地人都知道的事不省；因为不知道他从哪来、预算多少，每条都带自己的数字。八组，每组必答，每组 2 到 4 条：天气（最多 5 条，当地出名的那一样单独一条）、房价之外的钱（税率换算成一笔钱）、工作（行业、大雇主的名字和人数、岗位数和变化）、生活方式；然后是片区（每条都是两边对比）、房子（怎么盖的、怎么管的）、出行、学校（制度怎么运作）。谈不上好坏的事实放 Good to know。各县的房价和每年房产税留给人口普查局的数据，学区成绩留给城市页面；不写治安，不写搬家的杂事。一个都会区只问一次，由提问直接写成白话；问完逐条对着出处复查，按出处税率算出的例子允许，复查会把意思改反的整条去掉。重问一个都会区，只留最新这一次的。',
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
        since: '2026-12-25T00:33',
        en: 'Five chapters in twelve lines, three photographs a line.',
        zh: '五章共 12 句，每句配 3 张图。',
      },
      {
        v: 2,
        since: '2026-12-25T01:55',
        en: 'Thirteen lines, five for where to live: each part told by what it is like there; only its good pictures, their marks shown to the writer.',
        zh: '13 句，其中 5 句讲住哪：每个片区说那里是什么样；只给好图，并把评分给写稿的看。',
      },
      {
        v: 3,
        key: '5746560',
        since: '2026-12-25T04:28',
        en: 'Unhurried: twelve lines of one thought each, 150 to 165 words, no more figures in a line than it has photographs.',
        zh: '放慢：12 句，每句只说一件事，共 150–165 个词，一句里的数字不多于它的图。',
      },
      {
        v: 4,
        key: 'c2f0951',
        since: '2026-12-28T10:48',
        en: 'Fourteen lines from the research of phase1407. Five for where to live: two of them the public schools — how they are run, then the two or three districts whose figure of the state’s measure is highest, beside the state’s, never a rank and never a district under the state’s figure. The commute chapter opens on the work: how many jobs, the largest industry, the two largest employers. Three for Life: two of weather (the summer and the winter; then what the averages do not say), one of weekends. Each part is told with what the research weighs of it: home values, job centres, rail, miles from the core.',
        zh: '按 phase1407 的新调研写 14 句。「住哪」五句，其中两句讲公立学校：先讲怎么办学，再讲州指标最高的两三个学区和全州数字，不排名，不点低于全州的学区。「通勤」第一句讲工作：多少岗位、最大的行业、最大的两家雇主。「Life」三句：天气两句（夏天和冬天；平均数说不出来的），周末一句。讲每个片区时带上调研给的房价、就业中心、轨道和离核心的英里数。',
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
