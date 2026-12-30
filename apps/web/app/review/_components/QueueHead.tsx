/**
 * What stands over the review queue (phase1032, 1039; its own file since
 * phase1264): the queues as count tiles, what the one on show is narrowed to
 * and how it is drawn, and the way through its pages.
 */
import type { QueueItem } from '@/lib/review/boards';
import type { Production } from '@/lib/review/production';
import {
  LEVELS,
  type Level,
  type QueueKey,
  type QueueParams,
  citiesAmong,
  queueHref,
} from '@/lib/review/queue-view';
import Link from 'next/link';
import type { ReviewWords } from '../words';
import { QueueFind } from './QueueFind';

/**
 * One tab per queue; `act` = a person's turn, the rest wait on the Mac. What
 * each is called and the line under it are in `words.ts` (`queues`).
 */
export const QUEUES: Array<{
  key: QueueKey;
  states: QueueItem['state'][];
  act: boolean;
}> = [
  { key: 'review', states: ['review'], act: true },
  { key: 'fixing', states: ['fixing'], act: false },
  { key: 'rendering', states: ['rendering'], act: false },
  { key: 'show', states: ['live', 'show'], act: false },
  { key: 'waiting', states: ['waiting'], act: false },
];

/**
 * The queues as count tiles, always on top, so every queue is one tap away on a
 * phone. Before them, the communities researched and waiting for a board
 * (phase1297); `made` is null when they could not be counted. On show counts
 * both its kinds, films and basic cards (phase1549; owner 2026-12-30:
 * 「上线的数量应该包括基本卡」); `basic` is null when those could not be.
 */
export function Tabs({
  on,
  items,
  made,
  basic,
  params,
  w,
}: {
  on: QueueKey | 'activity';
  items: QueueItem[];
  made: Pick<Production, 'toMake' | 'stopped'> | null;
  basic: number | null;
  params: QueueParams;
  w: ReviewWords;
}) {
  // Level, city and view go with you from queue to queue; a name was typed for one.
  const queue = (q: QueueKey) =>
    queueHref(params, {
      q,
      of: 'video',
      name: undefined,
      v: undefined,
      // The production table opens on what is waiting for a board, as "To make" always meant.
      st: q === 'make' ? 'researched' : undefined,
      tab: 'list',
      one: undefined,
      view: params.view === 'activity' ? 'list' : params.view,
    });
  const tiles = [
    { key: 'make' as const, n: made?.toMake, act: false },
    ...QUEUES.map((q) => {
      const n = items.filter((i) => q.states.includes(i.state)).length;
      if (q.key === 'show')
        return { key: q.key, n: basic === null ? undefined : n + basic, act: q.act };
      // A film that stopped for want of photos has no board to be counted by.
      const stopped = q.key === 'waiting' ? (made?.stopped.length ?? 0) : 0;
      return { key: q.key, n: n + stopped, act: q.act };
    }),
  ];
  return (
    <div className="mb-3">
      <div className="grid grid-cols-3 gap-1.5 sm:max-w-3xl sm:grid-cols-6">
        {tiles.map((q) => {
          const active = on === q.key;
          return (
            <Link
              key={q.key}
              href={queue(q.key)}
              className={`rounded-[10px] border px-1 py-2 text-center ${
                active ? 'border-green bg-green text-white' : 'border-line bg-surface'
              }`}
            >
              <div
                className={`font-semibold text-[22px] leading-none ${
                  active ? '' : q.act && q.n ? 'text-green' : 'text-ink2'
                }`}
              >
                {q.n ?? '–'}
              </div>
              <div className={`mt-1 text-[11.5px] leading-tight ${active ? '' : 'text-ink2'}`}>
                {w.queues[q.key].title}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-ink2">{on === 'activity' ? w.activityHint : w.queues[on].hint}</span>
        <Link
          href={queueHref(params, { view: 'activity' })}
          className={`shrink-0 ${on === 'activity' ? 'font-semibold text-ink' : 'text-green underline'}`}
        >
          {w.activity}
        </Link>
      </div>
    </div>
  );
}

const chip = (on: boolean) =>
  `whitespace-nowrap rounded-full border px-3 py-1 text-[13px] ${
    on ? 'border-green bg-green text-white' : 'border-line bg-surface hover:border-green'
  }`;

/** What is on show, in its two kinds (phase1546): the films, and the basic cards of the places without one. */
export function ShownKinds({
  params,
  films,
  basic,
  w,
}: { params: QueueParams; films: number; basic: number | null; w: ReviewWords }) {
  const kinds = [
    { of: 'video' as const, n: films },
    { of: 'basic' as const, n: basic },
  ];
  return (
    <div className="mb-3 flex gap-4 border-line border-b">
      {kinds.map((k) => (
        <Link
          key={k.of}
          href={queueHref(params, { of: k.of, city: undefined, name: undefined })}
          className={`-mb-px border-b-2 px-1 pb-2 text-[15px] ${
            params.of === k.of ? 'border-green font-semibold' : 'border-transparent text-ink2'
          }`}
        >
          {w.shownKinds[k.of]} {k.n ?? '–'}
        </Link>
      ))}
    </div>
  );
}

/** What to narrow the basic cards to. */
export function NarrowBasic({
  params,
  counts,
  w,
}: { params: QueueParams; counts: Record<Level, number>; w: ReviewWords }) {
  return (
    <>
      <p className="mt-0 mb-2.5 text-[13px] text-ink2">{w.basicHint}</p>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <Link href={queueHref(params, { level: undefined })} className={chip(!params.level)}>
          {w.all(LEVELS.reduce((n, l) => n + counts[l], 0))}
        </Link>
        {LEVELS.map((l) => (
          <Link key={l} href={queueHref(params, { level: l })} className={chip(params.level === l)}>
            {w.levels[l].many} {counts[l]}
          </Link>
        ))}
        <QueueFind key={params.name ?? ''} params={params} />
        <Link
          href={queueHref(params, { sort: params.sort === 'new' ? 'old' : 'new' })}
          className="ml-auto whitespace-nowrap text-[13px] text-green underline"
        >
          {params.sort === 'new' ? w.newestFirst : w.oldestFirst}
        </Link>
      </div>
    </>
  );
}

/** What to narrow the queue to, and how to draw it. */
export function Narrow({
  params,
  inQueue,
  w,
}: { params: QueueParams; inQueue: QueueItem[]; w: ReviewWords }) {
  // All three, a level with none too: left out, it reads as one that does not exist.
  const levels = LEVELS.map((l) => ({
    key: l,
    n: inQueue.filter((i) => i.level === l).length,
  }));
  const side = (on: boolean) =>
    `px-2.5 py-1 text-[13px] ${on ? 'bg-ink text-white' : 'bg-surface'}`;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5">
      <Link href={queueHref(params, { level: undefined })} className={chip(!params.level)}>
        {w.all(inQueue.length)}
      </Link>
      {levels.map((l) => (
        <Link
          key={l.key}
          href={queueHref(params, { level: l.key })}
          className={chip(params.level === l.key)}
        >
          {w.levels[l.key].many} {l.n}
        </Link>
      ))}
      <QueueFind
        key={`${params.q}|${params.name ?? ''}`}
        params={params}
        cities={citiesAmong(inQueue.filter((i) => !params.level || i.level === params.level))}
      />
      <div className="ml-auto flex items-center gap-3">
        <Link
          href={queueHref(params, { sort: params.sort === 'new' ? 'old' : 'new' })}
          className="whitespace-nowrap text-[13px] text-green underline"
        >
          {params.sort === 'new' ? w.newestFirst : w.oldestFirst}
        </Link>
        <div className="flex overflow-hidden rounded-lg border border-line">
          <Link href={queueHref(params, { view: 'list' })} className={side(params.view === 'list')}>
            {w.list}
          </Link>
          <Link
            href={queueHref(params, { view: 'cards' })}
            className={side(params.view === 'cards')}
          >
            {w.cards}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function Pages({
  params,
  page,
  pages,
  total,
  w,
}: { params: QueueParams; page: number; pages: number; total: number; w: ReviewWords }) {
  const step = 'rounded-lg border border-line bg-surface px-3 py-1.5';
  return (
    <div className="flex items-center justify-center gap-3 py-2 text-[13px]">
      {page > 1 ? (
        <Link href={queueHref(params, { page: page - 1 })} className={`${step} hover:border-green`}>
          {w.previous}
        </Link>
      ) : null}
      <span className="text-ink2">{w.pageOf(page, pages, total)}</span>
      {page < pages ? (
        <Link href={queueHref(params, { page: page + 1 })} className={`${step} hover:border-green`}>
          {w.next}
        </Link>
      ) : null}
    </div>
  );
}
