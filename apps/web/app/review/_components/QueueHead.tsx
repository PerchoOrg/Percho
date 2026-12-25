/**
 * What stands over the review queue (phase1032, 1039; its own file since
 * phase1264): the queues as count tiles, what the one on show is narrowed to
 * and how it is drawn, and the way through its pages.
 */
import type { QueueItem } from '@/lib/review/boards';
import {
  LEVELS,
  LEVEL_WORDS,
  type QueueKey,
  type QueueParams,
  citiesAmong,
  queueHref,
} from '@/lib/review/queue-view';
import Link from 'next/link';
import { QueueFind } from './QueueFind';

/** One tab per queue; `act` = a person's turn, the rest wait on the Mac. */
export const QUEUES: Array<{
  key: QueueKey;
  title: string;
  states: QueueItem['state'][];
  act: boolean;
  hint: string;
}> = [
  {
    key: 'review',
    title: 'To review',
    states: ['review'],
    act: true,
    hint: 'Your turn. Tap any photo that is wrong, then Pass or Send back.',
  },
  {
    key: 'fixing',
    title: 'Fixing',
    states: ['fixing'],
    act: false,
    hint: 'Nothing to do. The Mac is replacing the photos sent back; the board returns to To review.',
  },
  {
    key: 'rendering',
    title: 'Rendering',
    states: ['rendering'],
    act: false,
    hint: 'Nothing to do. The Mac is making the film; it goes on show when ready.',
  },
  {
    key: 'show',
    title: 'On show',
    states: ['live', 'show'],
    act: false,
    hint: 'Every film on show. Open one to watch it; send it back if something is wrong.',
  },
  {
    key: 'waiting',
    title: 'Need photos',
    states: ['waiting'],
    act: false,
    hint: 'Parked: too few photos inside the community, or a shot with no better photo to take. Open one to see why, and review it again if you would pass it.',
  },
];

/** The queues as count tiles, always on top, so every queue is one tap away on a phone. */
export function Tabs({
  on,
  items,
  params,
}: { on: QueueKey | 'activity'; items: QueueItem[]; params: QueueParams }) {
  // Level, city and view go with you from queue to queue; a name was typed for one.
  const queue = (q: QueueKey) =>
    queueHref(params, {
      q,
      name: undefined,
      view: params.view === 'activity' ? 'list' : params.view,
    });
  return (
    <div className="mb-3">
      <div className="grid grid-cols-5 gap-1.5 sm:max-w-2xl">
        {QUEUES.map((q) => {
          const n = items.filter((i) => q.states.includes(i.state)).length;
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
                  active ? '' : q.act && n > 0 ? 'text-green' : 'text-ink2'
                }`}
              >
                {n}
              </div>
              <div className={`mt-1 text-[11.5px] leading-tight ${active ? '' : 'text-ink2'}`}>
                {q.title}
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-ink2">
          {on === 'activity'
            ? 'Who reviewed what this week.'
            : QUEUES.find((q) => q.key === on)?.hint}
        </span>
        <Link
          href={queueHref(params, { view: 'activity' })}
          className={`shrink-0 ${on === 'activity' ? 'font-semibold text-ink' : 'text-green underline'}`}
        >
          Activity
        </Link>
      </div>
    </div>
  );
}

/** What to narrow the queue to, and how to draw it. */
export function Narrow({ params, inQueue }: { params: QueueParams; inQueue: QueueItem[] }) {
  // All three, a level with none too: left out, it reads as one that does not exist.
  const levels = LEVELS.map((l) => ({
    key: l,
    n: inQueue.filter((i) => i.level === l).length,
  }));
  const chip = (on: boolean) =>
    `whitespace-nowrap rounded-full border px-3 py-1 text-[13px] ${
      on ? 'border-green bg-green text-white' : 'border-line bg-surface hover:border-green'
    }`;
  const side = (on: boolean) =>
    `px-2.5 py-1 text-[13px] ${on ? 'bg-ink text-white' : 'bg-surface'}`;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5">
      <Link href={queueHref(params, { level: undefined })} className={chip(!params.level)}>
        All {inQueue.length}
      </Link>
      {levels.map((l) => (
        <Link
          key={l.key}
          href={queueHref(params, { level: l.key })}
          className={chip(params.level === l.key)}
        >
          {LEVEL_WORDS[l.key].many} {l.n}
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
          {params.sort === 'new' ? 'Newest first ⇅' : 'Oldest first ⇅'}
        </Link>
        <div className="flex overflow-hidden rounded-lg border border-line">
          <Link href={queueHref(params, { view: 'list' })} className={side(params.view === 'list')}>
            List
          </Link>
          <Link
            href={queueHref(params, { view: 'cards' })}
            className={side(params.view === 'cards')}
          >
            Cards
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
}: { params: QueueParams; page: number; pages: number; total: number }) {
  const step = 'rounded-lg border border-line bg-surface px-3 py-1.5';
  return (
    <div className="flex items-center justify-center gap-3 py-2 text-[13px]">
      {page > 1 ? (
        <Link href={queueHref(params, { page: page - 1 })} className={`${step} hover:border-green`}>
          ← Previous
        </Link>
      ) : null}
      <span className="text-ink2">
        Page {page} of {pages} · {total} in all
      </span>
      {page < pages ? (
        <Link href={queueHref(params, { page: page + 1 })} className={`${step} hover:border-green`}>
          Next →
        </Link>
      ) : null}
    </div>
  );
}
