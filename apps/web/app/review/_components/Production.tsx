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
 * The other tab is every prompt and rule set with its version, and how many
 * places on show stand on it. Nothing here is answered: boards are made by the
 * loops and by the owner's word.
 */
import { PARTS, LEVELS as PART_LEVELS } from '@/lib/content/parts';
import { PROMPTS_TODAY } from '@/lib/content/prompts-today';
import {
  TRACKS,
  type Track,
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
      {v === 0 ? mw.older : `v${v}`}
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

/** Run by name now and then, or for a repair: told under the others, not among them. */
const SELDOM: ReadonlySet<TrackKey> = new Set<TrackKey>([
  'lines.narration',
  'lines.where',
  'lines.without',
  'city.story',
  'city.section',
]);

/**
 * How many of a level's places on show stand on each version of a track. A
 * metro area's film is kept off air, so its places are counted as made.
 */
function countsAt(data: ProductionData, level: Level, track: TrackKey): Map<number, number> {
  const out = new Map<number, number>();
  for (const [place, on] of Object.entries(level === 'area' ? data.stamps : data.shown)) {
    const v = on[track];
    if (v !== undefined && place.startsWith(`${level}:`)) out.set(v, (out.get(v) ?? 0) + 1);
  }
  return out;
}

/** What a track is by today and was before: its versions with their places, then the prompt itself. */
function TrackDetail({
  track: key,
  counts,
  w,
  mw,
}: {
  track: TrackKey;
  counts: Map<number, number>;
  w: ReviewWords;
  mw: MakeWords;
}) {
  const track: Track = TRACKS[key];
  const now = currentVersion(key);
  const prompts = track.kind === 'prompt' ? (PROMPTS_TODAY[key]?.() ?? []) : [];
  return (
    <>
      <table className="mb-3 w-full text-[12.5px]">
        <tbody>
          {[...versionsOf(key)].reverse().map((r) => (
            <tr key={r.v} className="border-line border-t align-top first:border-t-0">
              <td className="w-14 py-1">
                <Mark track={key} v={r.v} mw={mw} />
              </td>
              <td className="py-1 pr-3">
                {w.promptChange(r)}
                {(r.same ?? []).map((x) => (
                  <div key={x.since + x.en} className="text-[12px] text-ink2">
                    {mw.sameWording} {x.since.replace('T', ' ')} — {w.promptChange(x)}
                  </div>
                ))}
              </td>
              <td className="w-[120px] whitespace-nowrap py-1 text-right text-ink2">
                {r.since.slice(0, 10)}
                {track.asFound && r.v === now ? null : (
                  <div>
                    {mw.onShow} {counts.get(r.v) ?? 0}
                  </div>
                )}
              </td>
            </tr>
          ))}
          {counts.get(0) && !track.asFound ? (
            <tr className="border-line border-t align-top">
              <td className="py-1">
                <Mark track={key} v={0} mw={mw} />
              </td>
              <td className="py-1 pr-3 text-ink2">{mw.before}</td>
              <td className="whitespace-nowrap py-1 text-right text-ink2">
                {mw.onShow} {counts.get(0)}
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
    </>
  );
}

/** One prompt or rule set in a cell: its version, its name (which opens it), and where the places on show stand. */
function TrackLine({
  track: key,
  level,
  alone,
  data,
  w,
  mw,
}: {
  track: TrackKey;
  level: Level;
  /** The only one in its cell: the row has said what it is. */
  alone: boolean;
  data: ProductionData;
  w: ReviewWords;
  mw: MakeWords;
}) {
  const track: Track = TRACKS[key];
  const now = currentVersion(key);
  const counts = countsAt(data, level, key);
  const places = Object.keys(level === 'area' ? data.stamps : data.shown).filter((p) =>
    p.startsWith(`${level}:`),
  ).length;
  const older = track.asFound ? 0 : [...counts].reduce((n, [v, on]) => n + (v < now ? on : 0), 0);
  const name = said(mw.lang, track);
  const kind = track.kind === 'prompt' ? mw.prompt : mw.rules;
  return (
    <div className="flex items-baseline gap-1.5 py-[2px]">
      <Mark track={key} v={now} mw={mw} />
      <Pop label={alone ? kind : name.split(/[：:]/)[0]} title={name} close={mw.close}>
        <TrackDetail track={key} counts={counts} w={w} mw={mw} />
      </Pop>
      {track.asFound || counts.size === 0 ? null : (
        <span className="ml-auto whitespace-nowrap pl-2 tabular-nums">
          {older === 0 ? (
            // A number only where every place has a record, some were made before stamps were
            // kept; and for a film's lines, which one script of several wrote.
            <span className="text-green">
              ✓{counts.get(now) === places || key.startsWith('lines.') ? ` ${counts.get(now)}` : ''}
            </span>
          ) : (
            <>
              {counts.get(now) ?? 0}
              <span className="ml-1.5 text-amber-700">{mw.olderCount(older)}</span>
            </>
          )}
        </span>
      )}
    </div>
  );
}

/**
 * The versions as the pipeline is laid out (owner 2026-12-27, of a line a
 * track: 「太乱了 rows是管线的步骤和对应的prompt columns是community city area」): a
 * row a step, in the order a place goes through them; a column a level; in a
 * cell, what that step works by there. Since phase1390 (owner 2026-12-28:
 * 「所有版本都变成v1 … 更新admin里版本表有点乱」) every one begins at 1, a cell counts
 * its own level's places alone, says how many are on the version of today and
 * how many on an older one, and nothing where no older one is known; what is
 * run by name now and then is put away under the rest.
 */
export function VersionsTab({
  data,
  w,
  mw,
}: { data: ProductionData; w: ReviewWords; mw: MakeWords }) {
  const rows = PARTS.map((part, i) => ({ part, i })).filter(({ part }) =>
    PART_LEVELS.some((level) => (part.at[level]?.tracks ?? []).length > 0),
  );
  return (
    <>
      <p className="mt-0 mb-2 text-[12.5px] text-ink2">{mw.versionsHint}</p>
      <div className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[860px] table-fixed text-[13px]">
          <thead>
            <tr className="border-line border-b text-left text-[12px] text-ink2">
              <th className="w-[210px] px-3 py-1.5 font-medium">{mw.step}</th>
              {PART_LEVELS.map((level) => (
                <th key={level} className="px-3 py-1.5 font-medium">
                  {mw.levels[level]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ part, i }) => (
              <tr key={part.key} className="border-line border-t align-top first:border-t-0">
                <td className="px-3 py-2">
                  <span className="text-ink2">{i}</span>{' '}
                  <span className="font-semibold">{said(mw.lang, part)}</span>
                </td>
                {PART_LEVELS.map((level) => {
                  const tracks = (part.at[level]?.tracks ?? []) as TrackKey[];
                  const main = tracks.filter((t) => !SELDOM.has(t));
                  const seldom = tracks.filter((t) => SELDOM.has(t));
                  const lineOf = (t: TrackKey) => (
                    <TrackLine
                      key={t}
                      track={t}
                      level={level}
                      alone={tracks.length === 1}
                      data={data}
                      w={w}
                      mw={mw}
                    />
                  );
                  return (
                    <td key={level} className="border-line border-l px-3 py-1.5">
                      {tracks.length === 0 ? (
                        <span className="text-ink2">{mw.noSuchPart}</span>
                      ) : (
                        main.map(lineOf)
                      )}
                      {seldom.length > 0 ? (
                        <details>
                          <summary className="cursor-pointer text-[12px] text-ink2">
                            {mw.seldom(seldom.length)}
                          </summary>
                          {seldom.map(lineOf)}
                        </details>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
