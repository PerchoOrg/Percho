/**
 * /review's production table (phase1309), where "To make" was a page of ten
 * communities' research printed whole (phase1297; owner 2026-12-25: 「这个页面
 * 有点杂乱」). Three things, top to bottom:
 *
 *   · the pipeline as one table — every part in the order a place goes through
 *     it, who makes it, how it starts at each level, the version it stands at,
 *     and in red the places on show that an older version made;
 *   · what there is to film at each level and where it stands, the films' share
 *     of what FMLS sells beside it — every figure a way into the list;
 *   · the places, a line each, fifty a page, by their place on the list. A
 *     place's research opens from its line — a community's; since phase1333 a
 *     city's and a metro area's too.
 *
 * The other tab is every version of every prompt and rule set, with how many
 * places stand on each. Nothing here is answered: boards are made by the
 * loops and by the owner's word.
 */
import { PARTS, LEVELS as PART_LEVELS } from '@/lib/content/parts';
import { PROMPTS_TODAY } from '@/lib/content/prompts-today';
import {
  TRACKS,
  TRACK_KEYS,
  type TrackKey,
  currentVersion,
  versionsOf,
} from '@/lib/content/versions';
import type { KindCoverage } from '@/lib/fmls-stats/coverage';
import {
  type LevelCount,
  MAKE_STATES,
  type MakePlace,
  type MakeState,
  type Production as ProductionData,
  behind,
} from '@/lib/review/production';
import { type Level, type QueueParams, queueHref } from '@/lib/review/queue-view';
import Link from 'next/link';
import type { MakeWords } from '../make-words';
import type { ReviewWords } from '../words';
import { Pop } from './Pop';
import { QueueFind } from './QueueFind';

export const MAKE_PAGE = 50;

const pct = (share: number) => `${(share * 100).toFixed(1)}%`;
const chip = (on: boolean) =>
  `whitespace-nowrap rounded-full border px-3 py-1 text-[13px] ${
    on ? 'border-green bg-green text-white' : 'border-line bg-surface hover:border-green'
  }`;
const box = 'rounded-[10px] border border-line bg-surface';
const said = (lang: 'en' | 'zh', both: { en: string; zh: string }) => both[lang];

/** The places, the pipeline, or the versions. */
export function MakeTabs({ params, mw }: { params: QueueParams; mw: MakeWords }) {
  const side = (on: boolean) => `px-3 py-1 text-[13px] ${on ? 'bg-ink text-white' : 'bg-surface'}`;
  return (
    <div className="mb-3 flex w-fit overflow-hidden rounded-lg border border-line">
      {(['list', 'pipeline', 'versions'] as const).map((tab) => (
        <Link
          key={tab}
          href={queueHref(params, { tab, one: undefined })}
          className={side(params.tab === tab)}
        >
          {mw.tabs[tab]}
        </Link>
      ))}
    </div>
  );
}

/** The whole pipeline: a part a line, a level a column. */
export function PipelineTable({
  data,
  params,
  mw,
}: { data: ProductionData; params: QueueParams; mw: MakeWords }) {
  return (
    <>
      <p className="mt-0 mb-3 text-[13px] text-ink2">{mw.pipelineHint}</p>
      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[720px] text-[12.5px]">
          <thead>
            <tr className="text-left text-ink2">
              <th className="px-3 py-1.5 font-medium">{mw.step}</th>
              <th className="px-2 py-1.5 font-medium">{mw.by}</th>
              {PART_LEVELS.map((level) => (
                <th key={level} className="px-2 py-1.5 font-medium">
                  {mw.levels[level]}
                </th>
              ))}
              <th className="px-2 py-1.5 font-medium">{mw.layer}</th>
            </tr>
          </thead>
          <tbody>
            {PARTS.map((part, i) => (
              <tr key={part.key} className="border-line border-t align-top">
                <td className="px-3 py-1.5">
                  <span className="text-ink2">{i}</span>{' '}
                  <span className="font-semibold">{said(mw.lang, part)}</span>
                </td>
                <td className="px-2 py-1.5">
                  {part.makers.map((m) => (
                    <span
                      key={m}
                      className={`mr-1 whitespace-nowrap ${m === 'gemini-text' ? 'font-semibold text-red-700' : ''}`}
                    >
                      {mw.makers[m]}
                    </span>
                  ))}
                </td>
                {PART_LEVELS.map((level) => {
                  const at = part.at[level];
                  if (!at)
                    return (
                      <td key={level} className="px-2 py-1.5 text-ink2">
                        {mw.noSuchPart}
                      </td>
                    );
                  const late = (at.tracks ?? []).reduce((n, t) => n + behind(data.census[t], t), 0);
                  return (
                    <td key={level} className="px-2 py-1.5">
                      <span className={at.start === 'hand' ? 'text-amber-700' : ''}>
                        {mw.starts[at.start]}
                      </span>
                      {(at.tracks ?? []).map((t) => (
                        <span
                          key={t}
                          title={said(mw.lang, TRACKS[t])}
                          className="ml-1 rounded-full bg-green px-1.5 font-semibold text-[11px] text-white"
                        >
                          v{currentVersion(t)}
                        </span>
                      ))}
                      {late > 0 ? (
                        <Link
                          href={queueHref(params, {
                            tab: 'versions',
                            one: undefined,
                          })}
                          className="ml-1 whitespace-nowrap font-semibold text-red-700 underline"
                        >
                          {mw.behind(late)}
                        </Link>
                      ) : null}
                    </td>
                  );
                })}
                <td className="px-2 py-1.5 text-ink2">
                  {part.layer ? mw.layers[part.layer] : mw.noSuchPart}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** One level's figures, each a way into the list. */
function LevelLine({
  level,
  counts,
  shares,
  listed,
  params,
  mw,
}: {
  level: Level;
  counts: Record<MakeState, number>;
  shares?: Partial<Record<MakeState, number>>;
  listed: string;
  params: QueueParams;
  mw: MakeWords;
}) {
  const on = params.level === level || (!params.level && level === 'community');
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-line border-t px-3 py-2 first:border-t-0">
      <Link
        href={queueHref(params, {
          level,
          st: undefined,
          city: undefined,
          name: undefined,
          one: undefined,
        })}
        className={`w-28 shrink-0 font-semibold text-[14px] ${on ? 'text-green' : ''}`}
      >
        {mw.levels[level]}
      </Link>
      <span className="mr-1 text-[12.5px] text-ink2">{listed}</span>
      {[...MAKE_STATES].reverse().map((st) => (
        <Link
          key={st}
          href={queueHref(params, {
            level,
            st,
            city: undefined,
            name: undefined,
            one: undefined,
          })}
          className={chip(on && params.st === st)}
        >
          {level === 'area' && st === 'show' ? mw.areaCut : mw.states[st]}{' '}
          <span className="font-semibold">{counts[st]}</span>
          {shares?.[st] !== undefined ? (
            <span className="opacity-70"> · {pct(shares[st] ?? 0)}</span>
          ) : null}
        </Link>
      ))}
    </div>
  );
}

const countsOf = (c: KindCoverage): Record<MakeState, number> => ({
  show: c.show.n,
  board: c.board.n,
  researched: c.researched.n + c.begun.n,
  none: c.notStarted.n,
});
const sharesOf = (c: KindCoverage): Record<MakeState, number> => ({
  show: c.show.share,
  board: c.board.share,
  researched: c.researched.share + c.begun.share,
  none: c.notStarted.share,
});

/** What there is to film, and where it stands. */
export function Standing({
  data,
  params,
  mw,
}: { data: ProductionData; params: QueueParams; mw: MakeWords }) {
  const { community, city } = data.coverage;
  const listed = (c: KindCoverage) =>
    `${mw.listed} ${c.listed.n} · ${mw.ofFmls(pct(c.listed.share))}`;
  const area: LevelCount = data.area;
  return (
    <div className={`${box} mb-3`}>
      <LevelLine
        level="community"
        counts={countsOf(community)}
        shares={sharesOf(community)}
        listed={listed(community)}
        params={params}
        mw={mw}
      />
      <LevelLine
        level="city"
        counts={countsOf(city)}
        shares={sharesOf(city)}
        listed={listed(city)}
        params={params}
        mw={mw}
      />
      <LevelLine
        level="area"
        counts={area}
        listed={`${mw.listed} ${area.listed} · ${mw.areaList}`}
        params={params}
        mw={mw}
      />
      <div className="border-line border-t px-3 py-1 text-[12px] text-ink2">{mw.statesHint}</div>
      {data.countedAt ? (
        <div className="border-line border-t px-3 py-1 text-[12px] text-ink2">
          FMLS · {mw.counted(data.countedAt.slice(0, 10))}
        </div>
      ) : null}
    </div>
  );
}

export const RESEARCH_TRACK: Record<Level, TrackKey> = {
  community: 'research',
  city: 'city.research',
  area: 'area.research',
};
export const FACTS_TRACK: Record<Level, TrackKey> = {
  community: 'facts',
  city: 'city.facts',
  area: 'area.facts',
};
const BOARD_TRACK: Record<Level, TrackKey> = {
  community: 'plan.rules',
  city: 'city.film.rules',
  area: 'area.film.rules',
};

/** A version as a mark: green when it is today's, amber when an older one made it. */
function Mark({ track, v, mw }: { track: TrackKey; v: number | undefined; mw: MakeWords }) {
  if (v === undefined) return <span className="text-ink2">{mw.none}</span>;
  return (
    <span
      className={`rounded-full px-1.5 font-semibold text-[11.5px] ${
        v >= currentVersion(track) ? 'bg-green text-white' : 'bg-amber-100 text-amber-900'
      }`}
    >
      v{v}
    </span>
  );
}

/** The level and state shown, and the box that finds a place. */
export function PlaceFilter({
  params,
  level,
  among,
  mw,
}: { params: QueueParams; level: Level; among: MakePlace[]; mw: MakeWords }) {
  const cities = new Map<string, number>();
  for (const p of among) if (p.city) cities.set(p.city, (cities.get(p.city) ?? 0) + 1);
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 font-semibold text-[14px]">{mw.levels[level]}</span>
      <Link
        href={queueHref(params, { st: undefined, one: undefined })}
        className={chip(!params.st)}
      >
        {mw.everyState}
      </Link>
      {[...MAKE_STATES].reverse().map((st) => (
        <Link
          key={st}
          href={queueHref(params, { st, one: undefined })}
          className={chip(params.st === st)}
        >
          {level === 'area' && st === 'show' ? mw.areaCut : mw.states[st]}
        </Link>
      ))}
      {level === 'area' ? null : (
        <QueueFind
          key={`make|${level}|${params.name ?? ''}`}
          params={params}
          cities={[...cities].sort((a, b) => a[0].localeCompare(b[0]))}
        />
      )}
    </div>
  );
}

/** The places, a line each. */
export function PlaceTable({
  places,
  data,
  params,
  mw,
}: {
  places: MakePlace[];
  data: ProductionData;
  params: QueueParams;
  mw: MakeWords;
}) {
  const level = places[0]?.level ?? params.level ?? 'community';
  return (
    <div className={`${box} overflow-x-auto`}>
      <table className="w-full min-w-[640px] text-[13px]">
        <thead>
          <tr className="border-line border-b text-left text-[12px] text-ink2">
            <th className="w-12 px-3 py-1.5 font-medium">{mw.rank}</th>
            <th className="px-2 py-1.5 font-medium">{mw.place}</th>
            <th className="px-2 py-1.5 font-medium">{level === 'area' ? '' : mw.city}</th>
            <th className="px-2 py-1.5 text-right font-medium">
              {level === 'area' ? '' : mw.share}
            </th>
            <th className="px-2 py-1.5 font-medium" />
            <th className="px-2 py-1.5 font-medium">{mw.research}</th>
            <th className="px-2 py-1.5 font-medium">{mw.facts}</th>
            <th className="px-2 py-1.5 font-medium">{mw.board}</th>
          </tr>
        </thead>
        <tbody>
          {places.map((p) => {
            const stands = p.id ? (data.stamps[`${p.level}:${p.id}`] ?? {}) : {};
            const opens = p.id && stands[RESEARCH_TRACK[p.level]] !== undefined;
            return (
              <tr
                key={`${p.level}|${p.id ?? p.name}|${p.city ?? ''}`}
                className={`border-line border-b last:border-0 ${params.one === p.id ? 'bg-bg' : ''}`}
              >
                <td className="px-3 py-1.5 text-ink2">{p.rank ?? mw.none}</td>
                <td className="px-2 py-1.5 font-semibold">
                  {opens ? (
                    <Link
                      href={queueHref(params, {
                        one: p.id ?? undefined,
                        page: params.page,
                      })}
                      className="text-green underline"
                    >
                      {p.name}
                    </Link>
                  ) : (
                    p.name
                  )}
                  {p.id ? null : (
                    <span className="ml-1.5 font-normal text-[12px] text-amber-700">
                      {mw.noRow}
                    </span>
                  )}
                </td>
                <td className="px-2 py-1.5 text-ink2">{p.level === 'city' ? '' : p.city}</td>
                <td className="px-2 py-1.5 text-right text-ink2">
                  {p.share === null ? '' : `${(p.share * 100).toFixed(2)}%`}
                </td>
                <td className="whitespace-nowrap px-2 py-1.5">
                  <span
                    className={
                      p.state === 'show'
                        ? 'text-green'
                        : p.state === 'none'
                          ? 'text-ink2'
                          : 'text-amber-700'
                    }
                  >
                    {p.level === 'area' && p.state === 'show' ? mw.areaCut : mw.states[p.state]}
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <Mark
                    track={RESEARCH_TRACK[p.level]}
                    v={stands[RESEARCH_TRACK[p.level]]}
                    mw={mw}
                  />
                </td>
                <td className="px-2 py-1.5">
                  <Mark track={FACTS_TRACK[p.level]} v={stands[FACTS_TRACK[p.level]]} mw={mw} />
                </td>
                <td className="px-2 py-1.5">
                  <Mark track={BOARD_TRACK[p.level]} v={stands[BOARD_TRACK[p.level]]} mw={mw} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The level a track is of: its own, or every level's when more than one makes a part by it. */
const TRACK_LEVEL = (() => {
  const of = new Map<TrackKey, Set<Level>>();
  for (const part of PARTS)
    for (const level of PART_LEVELS) {
      const at = part.at[level];
      for (const t of [...(at?.tracks ?? []), ...Object.values(at?.stamps ?? {}).flat()]) {
        const levels = of.get(t as TrackKey) ?? new Set<Level>();
        of.set(t as TrackKey, levels);
        levels.add(level);
      }
    }
  return (key: TrackKey): Level | 'all' => {
    const levels = [...(of.get(key) ?? [])];
    return levels.length === 1 && levels[0] ? levels[0] : 'all';
  };
})();
const VERSION_GROUPS = ['community', 'city', 'area', 'all'] as const;

/**
 * Every prompt and rule set as one table, a line each and no line taller than
 * one (owner 2026-12-27: 「版本做成一个table 一页就能放下 具体的prompt可以做成一个
 * 点击才出现的悬浮框 改了什么是notes放到后面 重要的是现在的版本是啥 以及线上和
 * 管线的状态」). What it stands at and where the places stand come first: of the
 * places on show, and of all the places it was ever made for, how many are on
 * today's version. What the version changed is a note at the line's end. The
 * name opens the prompt as it is asked today and the track's history.
 * (A table since phase1315; until now the change stood in the middle and the
 * history opened under the line.)
 */
export function VersionsTab({
  data,
  w,
  mw,
}: { data: ProductionData; w: ReviewWords; mw: MakeWords }) {
  const th = 'px-2 py-1 font-medium whitespace-nowrap';
  const num = 'px-2 py-1 text-right tabular-nums whitespace-nowrap';
  const day = (since: string) => since.slice(0, 10);
  return (
    <>
      <p className="mt-0 mb-2 text-[12.5px] text-ink2">{mw.versionsHint}</p>
      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[820px] table-fixed text-[12.5px]">
          <thead>
            <tr className="border-line border-b text-left text-[11.5px] text-ink2">
              <th className={`${th} w-[250px]`}>{mw.item}</th>
              <th className={`${th} w-12`}>{mw.version}</th>
              <th className={`${th} w-[86px]`}>{mw.since}</th>
              <th className={`${th} w-[150px] text-right`}>{mw.liveCol}</th>
              <th className={`${th} w-[110px] text-right`}>{mw.everyCol}</th>
              <th className={th}>{mw.notes}</th>
            </tr>
          </thead>
          {VERSION_GROUPS.map((group) => {
            const keys = TRACK_KEYS.filter((k) => TRACK_LEVEL(k) === group);
            if (keys.length === 0) return null;
            return (
              <tbody key={group}>
                <tr className="border-line border-t bg-bg">
                  <td colSpan={6} className="px-2 py-0.5 font-semibold text-[12px]">
                    {group === 'all' ? mw.everyLevel : mw.levels[group]}
                  </td>
                </tr>
                {keys.map((key) => {
                  const track = TRACKS[key];
                  const versions = versionsOf(key);
                  const now = versions.at(-1);
                  const counts = new Map((data.census[key] ?? []).map((c) => [c.v, c]));
                  const at = now ? counts.get(now.v) : undefined;
                  const late = behind(data.census[key], key);
                  const shown = [...counts.values()].reduce((n, c) => n + c.show, 0);
                  const every = [...counts.values()].reduce((n, c) => n + c.all, 0);
                  const prompts = track.kind === 'prompt' ? (PROMPTS_TODAY[key]?.() ?? []) : [];
                  const note = now ? w.promptChange(now) : '';
                  return (
                    <tr key={key} className="border-line border-t">
                      <td className="truncate px-2 py-1">
                        <Pop
                          label={said(mw.lang, track)}
                          title={
                            <>
                              {said(mw.lang, track)}{' '}
                              <span className="font-normal text-ink2">
                                · {key} · v{now?.v ?? 0}
                              </span>
                            </>
                          }
                          close={mw.close}
                        >
                          <div className="mb-1 font-semibold">{mw.historyTitle}</div>
                          <table className="mb-3 w-full text-[12.5px]">
                            <tbody>
                              {[...versions].reverse().map((r) => (
                                <tr key={r.v} className="border-line border-t align-top">
                                  <td className="w-10 py-1">
                                    <span
                                      className={`rounded-full px-1.5 font-semibold text-[11px] ${r.v === now?.v ? 'bg-green text-white' : 'bg-amber-100 text-amber-900'}`}
                                    >
                                      v{r.v}
                                    </span>
                                  </td>
                                  <td className="w-[112px] whitespace-nowrap py-1 pr-2 text-ink2">
                                    {r.since.replace('T', ' ')}
                                  </td>
                                  <td className="py-1 pr-2">
                                    {w.promptChange(r)}
                                    {(r.same ?? []).map((s) => (
                                      <div key={s.since + s.en} className="text-[12px] text-ink2">
                                        {mw.sameWording} {s.since.replace('T', ' ')} —{' '}
                                        {w.promptChange(s)}
                                      </div>
                                    ))}
                                  </td>
                                  <td className="w-[150px] whitespace-nowrap py-1 text-right text-ink2">
                                    {mw.onShow} {counts.get(r.v)?.show ?? 0} · {mw.allPlaces}{' '}
                                    {counts.get(r.v)?.all ?? 0}
                                  </td>
                                </tr>
                              ))}
                              {counts.get(0) ? (
                                <tr className="border-line border-t">
                                  <td className="py-1 text-ink2">v0</td>
                                  <td />
                                  <td className="py-1 text-ink2">{mw.before}</td>
                                  <td className="whitespace-nowrap py-1 text-right text-ink2">
                                    {mw.onShow} {counts.get(0)?.show ?? 0} · {mw.allPlaces}{' '}
                                    {counts.get(0)?.all ?? 0}
                                  </td>
                                </tr>
                              ) : null}
                            </tbody>
                          </table>
                          {prompts.length > 0 ? (
                            <>
                              <div className="font-semibold">{mw.promptToday}</div>
                              <div className="mb-1 text-[12px] text-ink2">{mw.promptSample}</div>
                              {prompts.map((text, i) => (
                                <pre
                                  // biome-ignore lint/suspicious/noArrayIndexKey: a track's prompts are a fixed list in a fixed order
                                  key={i}
                                  className="mb-2 whitespace-pre-wrap rounded-lg border border-line bg-bg p-2.5 font-mono text-[11.5px] leading-[1.5]"
                                >
                                  {text}
                                </pre>
                              ))}
                            </>
                          ) : (
                            <div className="text-ink2">{mw.rulesNoPrompt}</div>
                          )}
                        </Pop>
                        <span className="ml-1.5 text-[11px] text-ink2">
                          {track.kind === 'prompt' ? mw.prompt : mw.rules}
                        </span>
                      </td>
                      <td className="px-2 py-1">
                        <span className="rounded-full bg-green px-1.5 font-semibold text-[11.5px] text-white">
                          v{now?.v ?? 0}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1 text-ink2">
                        {now ? day(now.since) : ''}
                      </td>
                      <td className={num}>
                        {counts.size === 0 ? (
                          <span className="text-ink2">{mw.none}</span>
                        ) : (
                          <>
                            <span className="font-semibold">{at?.show ?? 0}</span>
                            <span className="text-ink2"> / {shown}</span>
                            {late ? (
                              <span className="ml-1.5 font-semibold text-red-700">
                                {mw.behind(late)}
                              </span>
                            ) : null}
                          </>
                        )}
                      </td>
                      <td className={num}>
                        {counts.size === 0 ? (
                          <span className="text-ink2">{mw.none}</span>
                        ) : (
                          <>
                            <span className="font-semibold">{at?.all ?? 0}</span>
                            <span className="text-ink2"> / {every}</span>
                          </>
                        )}
                      </td>
                      <td className="truncate px-2 py-1 text-ink2" title={note}>
                        {note}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
      </div>
    </>
  );
}
