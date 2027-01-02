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
  // Which section of the Explore page each fact goes under (phase1530). Owner
  // 2026-12-30: 「分段 跑codex拿到每一条的类别」. A part of its own, not a wording
  // of `facts`: no fact is asked for, checked or worded otherwise by it.
  'facts.section': {
    kind: 'prompt',
    en: 'Facts: the section of the page each goes under',
    zh: 'Facts：每条放在页面的哪一段下面',
    versions: [
      {
        v: 1,
        key: 'b37c960',
        since: '2026-12-30T14:45',
        en: 'The first. Each fact a community’s page prints is given one of the page’s seven sections — Price, Homes, Community, Schools, Convenience, Getting around, Crime — or none, where no section is about it. What living here costs is Price even when it names the pool; using the pool is Community even when it mentions a fee; what a place outside charges at the door goes with that place. One run a community, nothing searched and no fact reworded.',
        zh: '第一版。小区页面上显示的每条 Fact，归到页面七段中的一段（Price、Homes、Community、Schools、Convenience、Getting around、Crime）；哪段都不讲它的就不归。讲住在这里要花多少钱的归 Price，哪怕提到泳池；讲怎么用泳池的归 Community，哪怕提到收费；小区外面的地方自己收的钱，跟着那个地方走。每个小区问一次，不上网查，也不改写任何一条。',
      },
    ],
  },
  // Which of the three heads each fact is drawn under, at every level
  // (phase1564). Owner 2026-12-30: 「我们可以分成三个档位 明显好的 不好不坏的
  // 需要注意的」, and of the thirteen places tried 「做」. A part of its own: no
  // fact is asked for, checked or worded otherwise by it.
  'facts.tier': {
    kind: 'prompt',
    en: 'Facts: Perks, Good to know or Heads up',
    zh: 'Facts：放在 Perks、Good to know 还是 Heads up',
    versions: [
      {
        v: 1,
        key: 'a56a09d',
        since: '2026-12-30T22:40',
        en: 'The first. Each fact a page prints goes under one of three heads, in the order that matters to a reader. Perks: a reader is glad of it. Heads up: it lasts (still so in two years; building work that ends does not) and it weighs on a household living there (could change the choice, about $1,000 or more, stops an ordinary use of the home, or is there every day with no way round). Good to know: everything else, whatever could go either way, and every school score. Heads up may be empty. One run a place, nothing searched and no fact reworded.',
        zh: '第一版。页面上的每条 Fact 归到三档之一，每档里最要紧的排最前。Perks：看了会高兴的。Heads up 要同时满足两条：两年后还在（会结束的施工不算），而且对住在这里的人分量够重（会影响选不选这里、要花约 $1,000 以上、限制房子的正常用法，或者每天都绕不开）。其余都归 Good to know，拿不准的和学校分数也放这里。Heads up 可以是空的。每个地方问一次，不上网查，也不改写任何一条。',
      },
    ],
  },
  // The employers, the count of jobs and the job centres a page's Work section
  // draws (phase1551). Owner 2026-12-30, of the employers being a sentence in a city's
  // Facts today and one Codex step to keep it as figures: 「可以」. A part of its
  // own: no fact is asked for or worded otherwise by it.
  'area.parts': {
    kind: 'prompt',
    en: 'Where to live: the parts of a metro area with no film',
    zh: 'Where to live：没有影片的都会区分成哪几片',
    versions: [
      {
        v: 1,
        key: 'abd1d02',
        since: '2027-01-02T07:45',
        en: 'The first. One search divides the area into four to seven parts as locals name them, each with the cities that stand for it and one plain sentence. No price, drive, rank or grade, and never who lives there: the page has its figures from other sources.',
        zh: '第一版。搜一次，按当地人的叫法把都会区分成四到七片，每片给出代表它的城市和一句平实的说明。不写房价、车程、排名，也不写住的是什么人：页面上的数字另有来源。',
      },
    ],
  },
  'work.employers': {
    kind: 'prompt',
    en: 'Work: the largest employers of a city whose Facts name none',
    zh: 'Work：Facts 里没有雇主的城市，上网查最大雇主',
    versions: [
      {
        v: 1,
        key: '2f49450',
        since: '2027-01-02T07:50',
        en: 'The first. One search for the five or six largest employers with a workplace in the city and how many people each has there, every count from a page that is opened and named. A count for the county, the state or the whole company does not stand in; fewer than two is no list.',
        zh: '第一版。搜一次，找在本市有工作地点的五六家最大雇主，以及各自在本市有多少人，每个数都要来自打开过的网页并给出网址。全县、全州或全公司的人数不能顶替；不足两家就不列。',
      },
      {
        v: 2,
        key: 'b014a8b',
        since: '2027-01-02T10:11',
        en: 'The ask says how many people work in the city, by the Census Bureau’s count, and how many of them the largest employer has at the least: one in fifty. A list whose first has fewer is of firms some page named, not of the largest (Ellenwood: 147 people of 14,298), so the run looks for the hospital, the school system, the offices, the airport or the biggest plant, or gives an empty list. A workplace that has closed since the count is left out. In code: the same one in fifty, and an employer of fewer than ten people is left out.',
        zh: '提问里写明本市有多少个工作岗位（人口普查局的数），以及最大的雇主至少该有多少人：五十分之一。清单上第一名还不到这个数，说明只是某个网页提到过的公司，不是最大的（Ellenwood：14,298 个岗位，第一名 147 人），这时要去找医院、学区、政府机构、机场或最大的工厂，找不到就不列。统计之后已经关门的也不列。代码里再挡一道同样的五十分之一，不到十个人的雇主也不列。',
      },
    ],
  },
  'work.figures': {
    kind: 'prompt',
    en: 'Work: employers, jobs and job centres, copied from the Facts',
    zh: 'Work：从 Facts 里抄出雇主、工作数和就业集中的地方',
    versions: [
      {
        v: 1,
        key: 'acfc9e3',
        since: '2026-12-30T17:57',
        en: 'The first. From the facts a city’s or a metro area’s page already prints, the figures its Work section draws are copied out: how many jobs the place holds and the year, each employer named with its head count there, and — a metro area’s only — the places its jobs are concentrated in. Nothing is searched and no number is worked out; in code, a count whose digits no fact writes is dropped, and a centre no fact names.',
        zh: '第一版。从城市或都会区页面已经显示的 Facts 里，把 Work 一段要画的数字抄出来：这个地方有多少工作、是哪一年的数，每家点了名的雇主在当地有多少人，以及（只对都会区）工作集中在哪几个地方。不上网查，也不推算任何数字；代码里再挡一道：Facts 里没写过的数字、没提到的地名都不留。',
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
        same: [
          {
            since: '2026-12-29T00:55',
            en: 'A place added while a city goes on show is asked for with the rest, and a school nothing is said of gets its grades from the state’s list. The ask did not change.',
            zh: '城市上线时新加的地方，跟其他地方一起写；没有介绍的学校，按州名单写上年级。问法没有变。',
          },
          {
            since: '2026-12-30T08:20',
            en: 'A school is found on the state’s list however either writes its name, and the list holds Washington’s schools besides Georgia’s. The ask did not change.',
            zh: '学校名字写法不同也能在州名单上对上；名单除了佐治亚，也有了华盛顿州的学校。问法没有变。',
          },
          {
            since: '2026-12-30T15:15',
            en: 'A city’s places are asked for with what its own research and film said of each; of a park or a thing to do they say nothing of, with what its photographs show. Until then most were asked for with nothing known, and left without a sentence. The ask did not change.',
            zh: '写城市里的地方时，把城市调研和影片里关于它的话一起给它；调研没提到的公园和去处，给它看照片里拍到了什么。之前多数地方什么资料都没给，所以空着。问法没有变。',
          },
        ],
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
        // `229717e` until phase1419: its sample here lost the in-town tellings' copies; the ask is the same.
        key: '4446121',
        since: '2026-12-28T06:34',
        en: 'Two or three facts a place, each with the page it came from and its kind (history, an event, a use, a record), then a second run that holds every one against its page. Not who owns, founded or cooks at a place, nor what a shop was before; no floor plans or permits; what a plan proposed is not a fact.',
        zh: '每个地方两三条事实，都带出处和类型（历史、活动、用途、记录），再跑一遍逐条对照原页面。不查谁开的、谁掌勺、店铺以前是什么；不要户型和许可证；规划里提出的东西不算事实。',
      },
    ],
  },
  'pictures.pick': {
    kind: 'prompt',
    en: 'A new film’s photographs: which are shown, before a word is written',
    zh: '新片选图：先定用哪些照片，再写词',
    versions: [
      {
        v: 1,
        key: '6fc92e0',
        since: '2026-12-28T23:40',
        en: 'Asked before any line is written, by what each photograph shows: about as many as ninety seconds play, three of a place at most, the community itself in the lead, then a week of living there; and which one the film opens on. The community’s good Facts go with it, so that there is a picture to tell each over.',
        zh: '写词之前先问：按每张照片拍的是什么来选，大约够放 90 秒，每处最多 3 张，小区自己是主角，再加上在这里过一周会去的地方；并选出开场的一张。同时给它看小区的「Good to know」，好让每条都有画面可配。',
      },
    ],
  },
  'lines.retell': {
    kind: 'prompt',
    en: 'The lines, written over photographs that are settled: a new film’s, and a film told again',
    zh: '台词：照片先定好，再照着写（新片和重讲都是这一套）',
    versions: [
      {
        v: 1,
        key: '54c93d5',
        since: '2026-12-28T06:34',
        en: 'A film on show told again by the new film’s rules, over the photographs it has: put together by kind, the first one staying first, the schools in one place. Written from the community’s Facts and what was found out when the film was made; nothing is searched for. How far the cities around are, and the county, are facts the writer may use to place it.',
        zh: '在线的片子照新片的规则重讲，照片不换：按类别放到一起，第一张不动，学校集中讲。依据社区的 Facts 和拍片时查到的资料，不再上网查。离周围城市多远、在哪个县，作为事实给写手，用不用由它定。',
        same: [
          {
            key: 'ddcba0f',
            since: '2026-12-28T23:40',
            en: 'New films are written by it too, once their photographs are chosen: the script that named its own pictures as it was written is gone. A community no picture shows is not spoken of as if it were on screen. Nothing else in the ask changed.',
            zh: '新片选好照片后也用它写词；以前那套「边写边挑照片」不再用。没有自己照片的小区，不说得像画面上就是它。其余问法没变。',
          },
        ],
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
      {
        v: 2,
        since: '2026-12-28T23:40',
        en: 'The photographs are settled first and put together by kind, schools with schools and food with food, as on the films on show; the lines are written over them. Of a place with better ones, the upright, the rooms and the dark ones are not offered. A photograph of the town filed as the community’s own stays out. An in-town neighborhood shows what can be reached on foot and is told as any other.',
        zh: '先定照片、按类别排好（学校跟学校、吃的跟吃的），再写词，和在线的片子一样。一个地方有更好的照片时，竖图、室内、天黑的不拿来选。归在小区名下、拍的却是镇上的照片不用。市区老街区只放走路能到的地方，讲法和别的小区一样。',
        same: [
          {
            since: '2026-12-29T01:40',
            en: 'A new film is not begun with fewer than three usable photographs of the community itself; it waits for footage. The community’s own photographs are waited for until they are enlarged, where some were counted out as too small. Where it sits is given to the writer as the city and county it is in and the miles, with nothing of what its address says.',
            zh: '小区自己能用的照片不到 3 张，新片先不做，等素材。小区自己的照片等放大完再排，以前有些没放大完就被当成太小而淘汰。给写手的位置资料只说在哪个市、哪个县、离周围多远，不再提地址写的是哪里。',
          },
          {
            since: '2026-12-29T07:56',
            en: 'A new film plays as many usable photographs of the community itself as there are, however few: the least of three is gone. With none at all it still waits for footage.',
            zh: '小区自己能用的照片有几张用几张，不再要求至少 3 张。一张都没有时，仍然等素材。',
          },
          {
            since: '2026-12-29T10:22',
            en: 'A new film opens on the community’s own gate or name sign where one is among its photographs, as the films on show do; else on the photograph chosen to open it.',
            zh: '新片选到小区自己的大门或名牌照片时，用它开场，和在线的片子一样；没有时，才用选图时挑的开场照片。',
          },
          {
            since: '2026-12-30T05:40',
            en: 'A museum or a landmark that is itself a house is shown by pictures of the house, where they are read as that house by name; they had been left out as one home for sale.',
            zh: '博物馆或历史地标本身就是一栋房子的，读图时认出是它的照片可以用；以前当成「单独一栋住宅」去掉了。',
          },
          {
            since: '2026-12-30T08:45',
            en: 'A Google place that only shares the community’s name is not the community’s own: a rental complex or a business called alike, another subdivision, a name that lacks a word of it and is no pool, club or office of it. Their pictures had played as its own pool and gym.',
            zh: '谷歌上只是名字像的地方不算小区自己的：同名的出租公寓或商家、别的小区、名字缺了一个词又看不出是泳池、会所、物业的。以前它们的照片会当成小区自己的泳池、健身房。',
          },
          {
            since: '2026-12-30T09:37',
            en: 'A picture whose own file says it is no photograph of the place, one made by a machine, an architect’s rendering or a stock library’s, is neither taken from a site nor shown.',
            zh: '文件名自己写明不是实拍的图：AI 画的、效果图、图库的，不从网站上取，也不放进片子。',
          },
          {
            since: '2026-12-30T18:30',
            en: 'The photographs are chosen first, by the size they will have, and only those the film shows are enlarged. Before, every usable one of its places was enlarged and waited for first. Those with words or a map pin to take out still are. The choice comes out the same.',
            zh: '先选图，按放大以后会有多大来判断，再只放大片子里用到的。以前是把所有能用的都放大完才开始选。有文字或地图图钉要去掉的，仍然先处理。选出来的图和以前一样。',
          },
          {
            since: '2026-12-31T00:11',
            en: 'A competitor’s mark in the corner is looked for on every picture offered, whatever brought it: a listing or a site as well as Google. It had been looked for on Google’s alone, and only on those of the first cut.',
            zh: '竞品的角标现在每张候选照片都查，不管是谷歌、房源还是官网来的；以前只查谷歌的，而且只查初选的那几张。',
          },
          {
            since: '2026-12-31T02:42',
            en: 'A picture refused because it was filed under the wrong place is still offered under the place it shows. The refusal had kept every copy of it out.',
            zh: '照片因为挂错地点被停用后，它挂在正确地点下的那一张照样可以选；以前会一起被挡掉。',
          },
          {
            since: '2026-12-31T04:52',
            en: 'A picture described as a drawing, an architect’s rendering or an illustration, is not shown. Only the name of its file had told it.',
            zh: '说明里写着是画出来的图（效果图、插图、图纸），不放进片子；以前只看文件名。',
          },
        ],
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
        same: [
          {
            key: '128a522',
            since: '2026-12-31T11:41',
            en: 'One more answer: whose the words on a picture are. With a photographer’s name or another firm’s mark on it — a ©, a web address, an account, a broker’s or a listing service’s logo — it is not used, by any film or page; the name had been painted out as a headline is. The place’s own name, a caption and a date are taken out as before. The other answers did not move.',
            zh: '多答一个问题：照片上的字是谁的。有摄影师的名字或别家公司的标志（©、网址、账号、经纪公司或房源平台的标），这张照片就不用，片子和页面都不用；以前是当标题一样涂掉。地方自己的名字、说明文字、日期照旧去掉。其它回答没有变化。',
          },
        ],
      },
    ],
  },
  // A read of its own, after `tag` (phase1403): asked inside the tagger's
  // prompt the six came back blunter and moved its `primary_category` on one
  // photograph in seven (phase1414).
  'tag.elsewhere': {
    kind: 'prompt',
    en: 'Photo reading: whether a photo filed as the community’s own shows another place',
    zh: '读图补充：归在小区名下的照片，拍的是不是别处',
    versions: [
      {
        v: 1,
        // `6154061` for its first hour: it took a skyline for another place, and what it had answered was asked again.
        key: 'b59af78',
        since: '2026-12-28T23:40',
        en: 'One question of each photograph that came with a home for sale and could play as the community itself: is its subject one of the town’s places — its square, its shops, a university, a stadium? Everything else is the community’s, a view over its homes with the skyline behind them too, and so is any doubt.',
        zh: '房源带来的、可能当成小区自己画面的照片，每张问一句：主体是不是镇上的地方：镇中心、商店、大学、体育场？其余都算小区自己的，包括背景带天际线的航拍；拿不准也算自己的。',
      },
      {
        v: 2,
        key: 'a1f558c',
        since: '2026-12-30T07:23',
        en: 'It is asked whose the place is: the community’s, the town’s, the public’s, or one home’s. A public park, a marina, a lake too large for one community, a back yard, a patio and a model home are no longer the community’s. The question carries what its homes’ listings name as shared, and is put to a stronger photo model. A view from the air over its homes stays its own, and so does any doubt.',
        zh: '改问这是谁的地方：小区的、镇上的、公众的，还是某一户自己的。公共公园、码头、大到不像小区能有的湖、某家的后院和露台、样板房，不再算小区自己的。问的时候附上这个小区的房源都写了哪些共用设施，并换成更强的读图模型。从空中拍自家房子的照片仍算小区的；拿不准也算小区的。',
      },
      {
        v: 3,
        key: 'e4e33c7',
        since: '2026-12-30T09:37',
        en: 'A picture of a web page whose file is named in words is asked about with that name, and another community’s or a rental complex’s own is an answer: a row of townhomes could be any community’s, and its file said “park-place-smyrna”. A file named by a number, and a picture that came with a home for sale, are asked about as before.',
        zh: '网页上的图，文件名里有字的，连文件名一起问；回答多了一种：别的小区或出租公寓的。一排联排别墅看不出是哪个小区的，文件名却写着「park-place-smyrna」。文件名只是编号的，还有房源带来的照片，问法不变。',
      },
    ],
  },
  'tag.view': {
    kind: 'prompt',
    en: 'Photo reading, a second short one: where it was taken from and what it is of',
    zh: '读图补充：从哪拍、什么光、拍的是什么',
    versions: [
      {
        v: 1,
        key: 'e9741e1',
        since: '2026-12-28T23:15',
        en: 'Six answers read off a photograph alone: taken from the air, a height, the ground or inside; day, low sun, dusk or night; what fills the frame (a town centre, a street, one building, a park, an event, roofs, a lawn, a sign…); people in it; bent by a wide lens; and whether a film about its town could open on it. Asked of the photographs a city’s writer is offered.',
        zh: '每张照片单独读，多答六个问题：从空中、高处、地面还是室内拍的；白天、斜阳、黄昏还是夜里；画面里是什么（镇中心、街、单栋楼、公园、活动、屋顶、草地、招牌…）；有没有人；有没有广角变形；能不能当这座城片子的第一张。只读城市写稿会看到的照片。',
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
        same: [
          {
            key: 'f710135',
            since: '2026-12-28T08:10',
            en: 'A board’s lines are put into Chinese too, for the reviewer, before the film is cut. How the app’s own words are asked for did not change.',
            zh: '审核台上的台词也翻成中文给审核的人看，不用等渲染。app 自己的文字怎么翻没有变。',
          },
          {
            since: '2026-12-30T14:00',
            en: 'The places on a city’s page are put into the languages too, as a community’s were; every city on show was done that day. How they are asked for did not change.',
            zh: '城市页上每个地方的一句话也翻，以前只翻社区页的；当天在上线的城市都补翻了。怎么翻没有变。',
          },
          {
            since: '2026-12-30T14:17',
            en: 'A metro area’s page is put into the languages too: its facts, its parts and what each is known for; both areas on show were done that day. How they are asked for did not change.',
            zh: '都会区页面也翻：事实、每个片区的名字和特点；当天在上线的两个都会区都补翻了。怎么翻没有变。',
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
        key: '0e90c18',
        since: '2026-12-11T01:41',
        en: 'One question for the whole city: its highlights, each with what the camera should show, and how its film is told — the hook, the spine, the tone and an opening no other city’s film has.',
        zh: '整座城市一个问题：亮点和每个亮点该拍什么，以及片子怎么讲——钩子、主线、语气、和别的城市不重样的开场。',
        // Owner 2026-12-28, of this wording being a version 2: 「调研全部归成v1」.
        // Asked again by both on four cities it found the same places — 14
        // names shared a city, where the old wording asked twice shares 11 to
        // 15 — and what it no longer asks the script no longer reads: a city
        // researched before it is not behind (phase1405).
        same: [
          {
            key: '75e0116',
            since: '2026-12-28T23:15',
            en: 'The places and the direction alone. What the city’s Facts are asked for by themselves is not researched here again: how its homes are built, its schools’ context, what living there trades off. No hook, tone or opening, and no list of how other cities’ films open; the angle is of the city today, its past only where it can still be seen or used. The steps and rules of the places are word for word what they were.',
            zh: '只问地方和方向。城市 Facts 已经单独问的东西这里不再重复调研：住宅形态、学校背景、取舍。不再要钩子、语气和开场，也不再附其它城市的开头句；角度写今天的城市，过去只在今天还看得到、用得上时才提。地方相关的步骤和规则一字未动。',
          },
        ],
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
  // One ask a city and one a county, made once and kept (`find-links.ts`,
  // phase1499). A place whose pages are in the tables was asked nothing and has
  // no stamp: it is not behind.
  'place.links': {
    kind: 'prompt',
    en: 'Links: a city’s and a county’s own pages, looked up where the code’s tables have none',
    zh: '链接：代码里的表没有的城市和县，去查它们自己的网页',
    asFound: true,
    versions: [
      {
        v: 1,
        key: '80bc6ce',
        since: '2026-12-30T06:50',
        en: 'For a city: its page on Redfin, its government’s site, and its own school district where it runs its own schools. For a county: its government’s site, its property records and its school district.',
        zh: '城市查三个：Redfin 上的城市页面、市政府网站、自己办学的城市的学区网站。县查三个：县政府网站、房产记录、学区网站。',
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
      {
        v: 2,
        key: 'ad4cd73',
        since: '2026-12-28T23:15',
        en: 'Told from the city’s Facts. The writer is given what the city’s page prints of them, less what is still to come; at least half the lines tell one, each in the section it belongs to, and each line keeps the facts it rests on. Homes and Commute keep one line of figures each. A trade-off is told only as the catch of a good thing, two lines at most, never first or last. Line 1 is the city in one sentence, by research’s reading of it, never its population; the past only for what is left of it to see or use. Cards print a fact’s own figure first and no building’s square feet. Research’s hook, tone, opening and trade-offs are not given to the writer. Each photograph comes with where it was taken from, its light and what it is of; the opening photograph is given to the writer, not chosen by it; under the first three lines the pictures are outside and by day. A city with no facts yet is told as before.',
        zh: '按城市 Facts 来讲。写稿拿到页面上印的 Facts（还没发生的不给）；至少一半的句子讲 Fact，各进它该在的那一段，每句记下它讲的是哪条。住房和通勤各只留一句数字。不好的事只作为一件好事后面的代价来讲，全片最多两句，不放开头结尾。第一句用一句话说这座城是什么样（按调研的角度），不讲人口；过去只讲今天还看得到、用得上的。字卡优先印 Fact 里的数字，不印建筑面积。调研定的钩子、语气、开场和取舍不再给写稿。每张照片带上从哪拍的、什么光、拍的是什么；开场那张直接告诉写稿，不让它自己挑；前三句的配图要室外、白天。还没有 Facts 的城市照旧。',
      },
      {
        v: 3,
        key: '5c40fdc',
        since: '2026-12-29T06:16',
        en: 'A section is as long as its good pictures carry: Schools, Homes and Commute are one or two lines each. Until now each was told in two lines of 14 words or more and had to fill 15% of the film, so a school with one photograph was spoken of for nine seconds.',
        zh: '每一段有多少好照片就讲多长：学校、住房、通勤各一到两句。以前每段必须两句、每句 14 个词以上、占全片 15%，只有一张照片的学校也要讲九秒。',
      },
      {
        v: 4,
        key: '424bc2f',
        since: '2026-12-29T06:47',
        en: 'Every section takes about 15% of the film again, two lines for Schools, Homes and Commute, so that the parts stay even: a mark to aim at, not a floor. One with few good pictures may come in under it.',
        zh: '每一段还是占全片 15% 左右，学校、住房、通勤各两句，让几个部分保持平衡。这是目标，不是硬性下限：好照片少的那一段可以少一点。',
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
        same: [
          {
            since: '2026-12-28T21:00',
            en: 'A part of the film under 15% of it is held longer as before, and what is still short is a note: the film is not refused for it. The card no longer names the parts.',
            zh: '某一段不到全片 15% 时照旧把照片放久一点，还不够就只提示，不再拒绝出片。卡片上已经不显示分段了。',
          },
        ],
      },
      {
        v: 2,
        since: '2026-12-28T23:15',
        en: 'The film opens on the photograph its views choose — a centre, a crowd or a street, outside, by day, unbent — not on the widest frame a word called aerial; a city with none fit to open on is named in the film’s notes. A place’s photographs are offered outside before a room, light before dark. A Homes or Commute line that still holds one picture long takes more from its section’s own — other neighbourhoods’ houses, a road, a station or the city seen wide — and with none of those the town’s centre from outside: a tax or a bus has no place of its own to show.',
        zh: '开场用「读图补充」选出来的那张：镇中心、人群或街，室外、白天、不变形；不再按描述里有没有 aerial 这个词取最宽的一张。库里没有够格开场照片的城市，会在片子的备注里点名。每个地方给写稿的照片，室外排在室内前面，亮的排在暗的前面。住房或通勤的句子如果一张图还是停得太久，就从本段自己的图里再取：别的小区的房子、道路、车站、城市全景；都没有就用镇中心的外景。税、巴士这类事没有自己的地方可拍。',
        same: [
          {
            since: '2026-12-29T00:55',
            en: 'A shot the writer asks a new Seedance clip for is planned as a photo: the render never bought one. Only clips already made count toward the three; a fourth plays as its photo and the film is not refused.',
            zh: '写稿时要新做的 Seedance，编排时就当普通照片，渲染本来就不会去买。只有已经做好的 clip 才算进「最多三个」；第四个改用照片，不再拒绝出片。',
          },
        ],
      },
      {
        v: 3,
        since: '2026-12-29T06:16',
        en: 'No section is held longer to fill a share of the film. A photograph taken out for the people in it gives way to another good one of the same place, where there is one.',
        zh: '不再为了凑满某一段的时长把照片拉长。因为有人而去掉的照片，同一地点还有好的就补上一张。',
      },
      {
        v: 4,
        since: '2026-12-29T06:47',
        en: 'A section short of about 15% of the film is given more good pictures of its places first, then held a little longer, spread over all its pictures and none past five seconds. What is still short stays so.',
        zh: '某一段不到全片 15% 左右时，先补它那些地点的好照片，再把每张都稍微放久一点，单张不超过五秒；还不够就不强求。',
        same: [
          {
            since: '2026-12-29T09:41',
            en: 'The pictures that bring Homes to its share are of houses: the centre of town, which had crept under it, is no longer taken for that.',
            zh: '给住房段补的照片只用住宅，不再拿镇中心的照片去补。',
          },
        ],
      },
      {
        v: 5,
        since: '2026-12-30T05:21',
        en: 'A Wikimedia photograph is taken only where its own page puts it here: taken within 60 miles of the city or, with no coordinates, filed or described under its state. A place is never put to the writer without a photograph. A town with eight good photographs is filmed; it was twelve.',
        zh: 'Wikimedia 的照片，要它自己的页面写明是本地的才用：有坐标的，看是不是在城市 60 英里以内；没有坐标的，看分类和说明里有没有写本州。没有照片的地点不再列给写稿的。好照片有八张的小镇就做，原来要十二张。',
        same: [
          {
            since: '2026-12-30T05:40',
            en: 'A museum or a landmark that is itself a house is shown by pictures of the house, where they are read as that house by name; they had been left out as one home for sale.',
            zh: '博物馆或历史地标本身就是一栋房子的，读图时认出是它的照片可以用；以前当成「单独一栋住宅」去掉了。',
          },
          {
            since: '2026-12-30T06:01',
            en: 'A figure’s card is never on the photograph of another place its line names, and a line’s cards come in the order they are said. A line with two figures near its end had shown each school under the other’s.',
            zh: '数字卡不会再出现在同一句里另一个地点的照片上；一句里有几张卡，按说到的先后出。以前句尾连着说两个数字时，两所学校的卡会贴反。',
          },
          {
            since: '2026-12-30T08:45',
            en: 'A picture on the city’s own site is a place’s only where the page is about that place: a tile that leads to another page, a banner that also stands on the front page or on another place’s, and anything on a page that never names the place stay out. A Wikimedia title names a place called by common words only with those words together. Pictures a site hands out by number are told apart; a page had given one of each shape.',
            zh: '城市官网上的图，那一页讲的就是这个地方才算它的：点进去是别的页面的小图、首页或别的地方页面上也有的横幅、整页没提到这个地方的图，都不用。地名全是常用词的，Wikimedia 的标题里要连在一起出现才算。网站按编号给图的，现在分得清是不同的图；以前同样形状的只留一张。',
          },
          {
            since: '2026-12-30T09:37',
            en: 'A picture whose own file says it is no photograph of the place, one made by a machine, an architect’s rendering or a stock library’s, is neither taken from a site nor shown.',
            zh: '文件名自己写明不是实拍的图：AI 画的、效果图、图库的，不从网站上取，也不放进片子。',
          },
          {
            since: '2026-12-31T00:11',
            en: 'A competitor’s mark in the corner is looked for on every picture, whatever brought it, and on what is put in a refused one’s place too. A refused picture gives way to the best usable one of its place; it had been the first the place held, not looked at.',
            zh: '竞品的角标现在每张照片都查，不管从哪里来，换上来的那张也查。被拒的照片由同一地点最好的一张能用的顶上；以前是随手拿第一张，换完也不再查。',
          },
          {
            since: '2026-12-31T01:00',
            en: 'A Wikimedia picture is filed under a place only where its title names that place and no other: not another school, library or museum, nor one in another town. Where both have coordinates it was taken within a mile of it, or somewhere along it for a trail or a river. What was found for a line and is of another place goes with the city’s general views, under the city’s name; it had been named for the line’s place. The city’s own views are taken within 10 miles of it; it was 60.',
            zh: 'Wikimedia 的照片，标题写的就是这个地方才挂到它名下：写着别的学校、图书馆、博物馆，或者别的镇，都不算。两边都有坐标的，要在一英里以内拍的；步道和河流可以是沿线。给某一句找来的图，拍的是别处的，归到城市全景里、写城市的名字；以前会写成那一句说的地点。城市自己的全景要在 10 英里以内拍的，原来是 60。',
          },
          {
            since: '2026-12-31T02:52',
            en: 'A place’s name stands on the film whole. It had been cut at 40 letters, often in the middle of a word.',
            zh: '地名在片子上写完整；以前超过 40 个字母就截断，常常断在词中间。',
          },
          {
            since: '2026-12-31T04:52',
            en: 'A picture described as a drawing, an architect’s rendering or an illustration, is not shown. Only the name of its file had told it.',
            zh: '说明里写着是画出来的图（效果图、插图、图纸），不放进片子；以前只看文件名。',
          },
        ],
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
        key: '9f74132',
        since: '2026-12-28T10:48',
        en: 'The parts of the area are the spine: each with its cities, what homes cost there, its job centres, rail, miles from the core and its school districts. Schools by how the state runs them and one measure of its own, never a rank. Work comes first in the commute chapter, weather first in Life. Every fact is held against its page before a script is written from it.',
        zh: '片区做骨架：每片问齐主要城市、房价区间、就业中心、轨道、离核心多少英里、学区。学校讲怎么办学，加州里公布的同一个指标，不排名。「通勤」先讲工作，「Life」先讲天气。每条事实先对着出处复查，再拿去写稿。',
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
        key: 'c2f0951',
        since: '2026-12-28T10:48',
        en: 'Fourteen lines. Five for where to live, two of them the public schools; the commute chapter opens on the work; three for Life, two of them the weather. Each part is told with what the research weighs of it: home values, job centres, rail, miles from the core.',
        zh: '14 句：「住哪」五句，其中两句讲公立学校；「通勤」第一句讲工作；「Life」三句，其中两句讲天气。讲每个片区时带上房价、就业中心、轨道和离核心的英里数。',
      },
      {
        v: 2,
        key: 'a4c17c9',
        since: '2026-12-28T20:50',
        en: 'Written from the research and from the area’s own Facts: what its page prints under Good to know and Trade-off, each already held against its source, is put to the writer by chapter, and a figure in one may be said with its card. A trade-off is said only where a chapter’s own question is about it; the film is not a list of drawbacks.',
        zh: '结合调研和都会区自己的 Facts 来写：页面上 Good to know / Trade-off 的每一条（都已对过出处）按章节给写稿的，里面的数字可以说、可以上卡片。Trade-off 只有在那一章本来就问到它时才说（夏天的热、通勤、税），说一次；片子不罗列缺点。',
      },
      {
        v: 3,
        key: '5a002eb',
        since: '2026-12-28T22:12',
        en: 'A leaning, not a rule: of a landmark everyone knows the area by, the writer leans to a view of the whole of it — from outside, across the water, from the air — before a view from inside it, and away from a picture taken through glass, where a place has both.',
        zh: '加了一句倾向，不是硬规则：都会区的标志性建筑，写稿的优先选能看到整体的照片（从外面、隔着水面、从空中），而不是从建筑里面往外拍的；隔着玻璃拍的容易有反光，同一个地方两种都有时选前一种。',
      },
      {
        v: 4,
        key: 'c8fbc14',
        since: '2026-12-28T23:56',
        en: 'A card is a figure: a line that says none — a part of the area, a weekend — has no card, and the cards that named the parts are gone. Cards of one line that measure the same thing end in the same words, which the film says once over them.',
        zh: '卡片只给数字：讲片区、讲周末的句子没有数字就不出卡片，原来写片区名字的卡片不要了。同一句里量同一件事的几张卡片，后半句用一样的词（「Marietta · typical home」），片子里只在上面写一次。',
      },
      {
        v: 5,
        key: 'f1ec502',
        since: '2026-12-29T00:54',
        en: 'A film, not a table: ten figures at most, a line says one figure or the two ends of a range (one card), never a run of places each with its own number, and at least four lines say none. Budget is the spread of the typical home and then its middle; property tax is its range across the counties; the districts with the highest figure share one figure; the work and the weather have one figure each.',
        zh: '是片子不是表格：全片最多十个数字；一句只说一个数字，或一个区间的两头（一张卡片）；不再「A 城多少、B 城多少、C 城多少」；至少四句没有数字。预算讲房价从哪到哪、再讲中间；房产税讲各县的区间；分数最高的几个学区共用一个数字；工作和天气各一个数字。',
      },
      {
        v: 6,
        key: 'f0c98ee',
        since: '2026-12-29T07:12',
        en: 'Told as someone who has lived there explaining how the place fits together: every line says what the newcomer could not see in the picture or guess from outside, and stands on a fact. No line describes its photograph, reads out a report or strings places together (two places a line at most). Ten to fourteen figures, every chapter at least one; the film opens on what an outsider gets wrong, with its two figures. The first two lines’ photographs are sharp and taken outside by day; a small photograph is marked soft and used only where a place has no other.',
        zh: '讲法改成「住了很久的人给新来的讲这地方是怎么回事」：每句讲照片里看不出、外地人猜不到的事，而且每句都有事实撑着。不描述照片，不念报告，不把地名串成一串（一句最多两个地名）。全片 10 到 14 个数字，每章至少一个；开头讲外地人最容易弄错的事，带两个数字。头两句的照片要清晰、白天、户外；小图标成「偏糊」，只有这个地方没有别的图时才用。',
      },
      {
        v: 7,
        key: '550d97f',
        since: '2026-12-29T07:45',
        en: 'It opens as a local would put it to a visitor, over the opening view and with no figure ("When someone says they live in Atlanta, they might live nowhere near this skyline"); the two figures that prove it begin line two. Its photographs are an area’s, not a neighbourhood’s: the scale of a place — a skyline, a view from the air, a whole street, a full stadium — and never a close picture of a few people at a market stall, in a classroom or on a playground.',
        zh: '开头像当地人对来客说话，配开场全景，不带数字（「有人说自己住在 Atlanta，可能离这片天际线很远」）；证明这句话的两个数字放到第二句开头。照片要都会区的尺度，不是社区的：天际线、航拍、整条街、坐满的球场；不用市场摊位前几个人、教室里、游乐场这种过于生活化的近景。',
        same: [
          {
            key: 'd6c27e9',
            since: '2026-12-29T08:30',
            en: 'The writer is no longer told that a line’s cards are drawn as one block: they are not.',
            zh: '不再告诉写稿的「一句的几张卡片会画成一块」，因为已经不这样画了。',
          },
          {
            key: '68e8622',
            since: '2026-12-29T08:34',
            en: 'The writer is told that no photograph offered has anyone in it, and to write no line that needs one.',
            zh: '告诉写稿的：给它的照片里都没有人，不要写需要有人的照片才能配的句子。',
          },
        ],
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
        same: [
          {
            since: '2026-12-28T21:00',
            en: 'A part of the film under 15% of it is held longer as before, and what is still short is a note: the film is not refused for it. The card no longer names the parts.',
            zh: '某一段不到全片 15% 时照旧把照片放久一点，还不够就只提示，不再拒绝出片。卡片上已经不显示分段了。',
          },
        ],
      },
      {
        v: 2,
        since: '2026-12-28T21:37',
        en: 'The film opens on the sight its research names first — its best wide view — and no longer on whichever of the first four sights has the highest mark. A place’s highest-marked wide view is offered to the writer in place of the photograph its scene lists first.',
        zh: '片子开头用调研点名的第一个地标（它最好的一张全景），不再在前四个地标里按评分挑。每个地方评分最高的全景会给到写稿的，不被「同景归并」排在第一的那张挤掉。',
      },
      {
        v: 3,
        since: '2026-12-28T23:56',
        en: 'One card a line. A line’s figures are one card that lists them, a row arriving as each is said, and it stays while the line’s photographs change behind it; a line’s one figure is the card it was; a card with no figure in it is not drawn. Before, every photograph brought a card of its own.',
        zh: '一句旁白最多一张卡片：一句里的几个数字列在同一张卡片里，说到哪个出哪一行，卡片停着不动，照片在后面换；一句只有一个数字时和以前一样；没有数字的卡片不画。以前是每张照片蹦一张。',
        same: [
          {
            since: '2026-12-29T00:54',
            en: 'A film can be told again over the photographs it has (`--keep-photos`): the same pictures in the same order under the same lines, new words and cards. A film made new is planned as before.',
            zh: '片子可以在原有照片上重讲（`--keep-photos`）：照片、顺序、每句配哪几张都不变，只换旁白和卡片。新做的片子编排方式不变。',
          },
        ],
      },
      {
        v: 4,
        since: '2026-12-29T07:12',
        en: 'Sharpness counts. A photograph is measured by how many of its own pixels cross the frame once it is cut upright: under 700 it is soft. A place offers its sharp photographs before its soft ones, and the film opens on the first named sight that has a sharp wide view taken by day (before: the first sight’s highest-marked wide view, whatever its size or light).',
        zh: '清晰度算数。照片裁成竖屏后横向还剩多少像素：不到 700 算「偏糊」。每个地方先给清晰的图，再给偏糊的；片头用调研点名的地标里第一个有「清晰、白天」全景的那个（以前是第一个地标里评分最高的全景，不管大小和光线）。',
      },
      {
        v: 5,
        since: '2026-12-29T07:48',
        en: 'A picture taken too near is not offered to an area’s film: a room, or a few people at a stall, a counter, a classroom, a playground. A place with nothing else is not shown.',
        zh: '拍得太近的照片不给都会区片用：室内，或者摊位前、柜台前、教室里、游乐场上的几个人。一个地方只有这种图，就不出现在片子里。',
      },
      {
        v: 6,
        since: '2026-12-29T08:30',
        en: 'No list card. A line’s figures are no longer one card with a row a figure; each figure is its own card on the photograph that is up as it is said, as it was before version 3. Cards that name no figure stay out.',
        zh: '不要列表卡片了：一句里的几个数字不再排成一张卡片里的几行，每个数字还是单独一张卡片，出在说到它时的那张照片上（和第 3 版之前一样）。没有数字的卡片照旧不出。',
      },
      {
        v: 7,
        since: '2026-12-29T08:34',
        en: 'No people. A photograph whose description has anyone in it — a crowd, a game, a pedestrian — is not offered to an area’s film, stricter than a city’s, which keeps a street with passers-by. And the opening is a clear view of the skyline where a named sight has one.',
        zh: '照片里不要有人：描述里出现人的照片（人群、比赛、一个行人）都不给都会区片用，比城市片严（城市片允许街上有路人）。片头优先用点名地标里清晰的天际线全景。',
      },
      {
        v: 8,
        since: '2026-12-29T09:24',
        en: 'The area’s rules for pictures — no people, nothing taken too near — are held where its photographs are pooled, so a refused photograph is never replaced by one that breaks them; and a photograph the Curator reads as people in front is out too, whatever its description says.',
        zh: '都会区的选图规则（不要有人、不要拍得太近）改在图库这一层执行，所以打回一张照片后换上来的也必须守规则；另外，编排时判定「人在前景」的照片也排除，不管文字描述里有没有提到人。',
        same: [
          {
            since: '2026-12-30T05:40',
            en: 'A museum or a landmark that is itself a house is shown by pictures of the house, where they are read as that house by name; they had been left out as one home for sale.',
            zh: '博物馆或历史地标本身就是一栋房子的，读图时认出是它的照片可以用；以前当成「单独一栋住宅」去掉了。',
          },
          {
            since: '2026-12-30T06:01',
            en: 'A figure’s card is never on the photograph of another place its line names. The order was already the one they are said in; the rule is now one with the cities’.',
            zh: '数字卡不会再出现在同一句里另一个地点的照片上。先后顺序本来就按说到的来；现在和城市片共用同一条规则。',
          },
          {
            since: '2026-12-30T09:37',
            en: 'A picture whose own file says it is no photograph of the place, one made by a machine, an architect’s rendering or a stock library’s, is neither taken from a site nor shown.',
            zh: '文件名自己写明不是实拍的图：AI 画的、效果图、图库的，不从网站上取，也不放进片子。',
          },
          {
            since: '2026-12-31T00:11',
            en: 'A competitor’s mark in the corner is looked for on every picture, whatever brought it, and on what is put in a refused one’s place too. A refused picture gives way to the best usable one of its place; it had been the first the place held, not looked at.',
            zh: '竞品的角标现在每张照片都查，不管从哪里来，换上来的那张也查。被拒的照片由同一地点最好的一张能用的顶上；以前是随手拿第一张，换完也不再查。',
          },
          {
            since: '2026-12-31T02:52',
            en: 'A place’s name stands on the film whole. It had been cut at 40 letters, often in the middle of a word.',
            zh: '地名在片子上写完整；以前超过 40 个字母就截断，常常断在词中间。',
          },
          {
            since: '2026-12-31T04:52',
            en: 'A picture described as a drawing, an architect’s rendering or an illustration, is not shown. Only the name of its file had told it.',
            zh: '说明里写着是画出来的图（效果图、插图、图纸），不放进片子；以前只看文件名。',
          },
        ],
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
  // A row with no key says the wording did not change.
  return last?.same?.filter((w) => w.key).at(-1)?.key ?? last?.key;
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
