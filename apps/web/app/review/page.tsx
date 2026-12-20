/**
 * The review queue (phase1032): every open storyboard by where it stands —
 * to review, being fixed, rendering, on show (all of them since phase1070) — one
 * queue at a time (`?q=`, count tiles on top; phase1039), and
 * `?view=activity`: who did what this week and why shots were sent back.
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import {
  type QueueItem,
  readActivity,
  readQueue,
  readWithoutOwnFootage,
} from '@/lib/review/boards';
import { createServiceClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Refresh } from './_components/Refresh';

export const dynamic = 'force-dynamic';

type Queue = 'review' | 'fixing' | 'rendering' | 'show' | 'waiting';

/** One tab per queue; `act` = a person's turn, the rest wait on the Mac. */
const QUEUES: Array<{
  key: Queue;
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
    hint: 'Your turn. Open a board, tap any photo that is wrong, then Pass or Send back.',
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

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

function status(it: QueueItem): { text: string; tone: string } | null {
  if (it.error) return { text: `Stopped: ${it.error}`, tone: 'text-red-700' };
  switch (it.state) {
    case 'review':
      if (it.heldBy) return { text: `${it.heldBy} is reviewing`, tone: 'text-amber-700' };
      if (it.heldMine) return { text: 'You are reviewing', tone: 'text-amber-700' };
      return it.note ? { text: it.note, tone: 'text-amber-700' } : null;
    case 'fixing':
      return { text: 'Replacing the shots sent back', tone: 'text-amber-700' };
    case 'rendering':
      return { text: `Passed by ${it.who ?? 'someone'} · on the Mac mini`, tone: 'text-amber-700' };
    case 'live':
      return { text: 'Going on show…', tone: 'text-green' };
    case 'show':
      return { text: `Put on show by ${it.who ?? 'someone'} · ${ago(it.at)}`, tone: 'text-green' };
    case 'waiting':
      return it.note ? { text: it.note, tone: 'text-ink2' } : null;
    default:
      return null;
  }
}

function Card({ it }: { it: QueueItem }) {
  const s = status(it);
  const open =
    (it.state === 'review' && !it.heldBy) ||
    (it.state === 'show' && Boolean(it.stream)) ||
    it.state === 'waiting' ||
    Boolean(it.error);
  const body = (
    <>
      {it.stream && it.state !== 'review' ? (
        <img
          src={`https://videodelivery.net/${it.stream}/thumbnails/thumbnail.jpg?time=6s&height=320`}
          alt=""
          loading="lazy"
          className="mb-2 aspect-video w-full rounded object-cover"
        />
      ) : (
        <div className="mb-2 grid grid-cols-4 gap-0.5">
          {it.thumbs.map((src) => (
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              className="aspect-[9/16] w-full rounded-sm bg-line object-cover"
            />
          ))}
        </div>
      )}
      <div className="font-semibold">
        {it.name}
        <span className="ml-1.5 rounded border border-line px-1 align-[1px] font-normal text-[11px] text-ink2 capitalize">
          {it.kind}
        </span>
        {it.withoutOwnFootage ? (
          <span className="ml-1.5 rounded border border-amber-300 bg-amber-50 px-1 align-[1px] font-normal text-[11px] text-amber-800">
            No community footage
          </span>
        ) : null}
      </div>
      <div className="text-[12.5px] text-ink2">
        {[it.place, `${it.shots} shots`, `board v${it.version}`].filter(Boolean).join(' · ')}
        {it.state === 'review' && it.fresh > 0 ? (
          <span className="font-semibold text-red-700"> · {it.fresh} new</span>
        ) : null}
      </div>
      {s ? <div className={`mt-1 text-[12.5px] ${s.tone}`}>{s.text}</div> : null}
    </>
  );
  const cls = 'mb-2 block rounded-[10px] border border-line bg-surface p-2.5';
  return open ? (
    <Link href={`/review/${it.id}`} className={`${cls} hover:border-green`}>
      {body}
    </Link>
  ) : (
    <div className={`${cls} ${it.heldBy ? 'opacity-60' : ''}`}>{body}</div>
  );
}

/** The queues as count tiles, always on top, so every queue is one tap away on a phone. */
function Tabs({ on, items }: { on: Queue | 'activity'; items: QueueItem[] }) {
  return (
    <div className="mb-3">
      <div className="grid grid-cols-5 gap-1.5 sm:max-w-2xl">
        {QUEUES.map((q) => {
          const n = items.filter((i) => q.states.includes(i.state)).length;
          const active = on === q.key;
          return (
            <Link
              key={q.key}
              href={`/review?q=${q.key}`}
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
          href="/review?view=activity"
          className={`shrink-0 ${on === 'activity' ? 'font-semibold text-ink' : 'text-green underline'}`}
        >
          Activity
        </Link>
      </div>
    </div>
  );
}

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const me = await requireReviewer();
  if (!me) redirect('/auth/continue?redirect=%2Freview');
  const sb = createServiceClient();
  const items = await readQueue(sb, me.id);
  const params = await searchParams;

  if (params.view === 'activity') {
    const a = await readActivity(sb);
    const max = Math.max(1, ...a.reasons.map((r) => r.count));
    return (
      <>
        <Tabs on="activity" items={items} />
        <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="space-y-4">
            <table className="w-full overflow-hidden rounded-[10px] border border-line bg-surface text-sm">
              <thead>
                <tr className="border-line border-b text-left text-ink2 text-xs">
                  <th className="px-3 py-2 font-medium">This week</th>
                  <th className="px-3 py-2 font-medium">Boards passed</th>
                  <th className="px-3 py-2 font-medium">Sent back</th>
                  <th className="px-3 py-2 font-medium">Put on show</th>
                </tr>
              </thead>
              <tbody>
                {a.people.map((p) => (
                  <tr key={p.name} className="border-line border-b last:border-0">
                    <td className="px-3 py-2">{p.name}</td>
                    <td className="px-3 py-2">{p.passed}</td>
                    <td className="px-3 py-2">{p.sentBack}</td>
                    <td className="px-3 py-2">{p.shown}</td>
                  </tr>
                ))}
                {a.people.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-3 text-ink2">
                      Nothing reviewed this week.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <table className="w-full overflow-hidden rounded-[10px] border border-line bg-surface text-sm">
              <tbody>
                {a.latest.map((l) => (
                  <tr
                    key={`${l.at}-${l.place}-${l.what}`}
                    className="border-line border-b last:border-0"
                  >
                    <td className="px-3 py-2">
                      {l.who} {l.what}
                    </td>
                    <td className="px-3 py-2">
                      {l.place}
                      {l.reasons ? (
                        <span className="text-ink2"> · {l.reasons.join(', ')}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-ink2">{ago(l.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-[10px] border border-line bg-surface p-4">
            <div className="font-semibold text-sm">Why shots were sent back · this week</div>
            <div className="mt-2 space-y-1.5">
              {a.reasons.map((r) => (
                <div key={r.reason} className="flex items-center gap-2 text-sm">
                  <span className="w-40 shrink-0">{r.reason}</span>
                  <i
                    className="block h-2 rounded bg-green"
                    style={{ width: `${Math.round((r.count / max) * 160)}px` }}
                  />
                  <span>{r.count}</span>
                </div>
              ))}
              {a.reasons.length === 0 ? <div className="text-ink2 text-sm">None yet.</div> : null}
            </div>
            <p className="mt-3 mb-0 text-ink2 text-sm">
              A reason that keeps coming back becomes a pipeline rule, so the same kind of photo
              stops reaching a board.
            </p>
          </div>
        </div>
      </>
    );
  }

  const queue = QUEUES.find((q) => q.key === params.q) ?? QUEUES[0];
  const tracked = queue?.key === 'waiting' ? await readWithoutOwnFootage(sb) : [];
  // Boards someone else holds go last: the ones you can open come first.
  const list = items
    .filter((i) => queue?.states.includes(i.state))
    .sort((a, b) => Number(Boolean(a.heldBy)) - Number(Boolean(b.heldBy)));
  return (
    <>
      <Refresh />
      <Tabs on={queue?.key ?? 'review'} items={items} />
      {list.length === 0 ? (
        <div className="rounded-[10px] border border-line bg-surface px-3 py-6 text-center text-ink2 text-sm">
          Nothing here right now.
        </div>
      ) : (
        <div className="grid items-start gap-x-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((it) => (
            <Card key={it.id} it={it} />
          ))}
        </div>
      )}
      {tracked.length > 0 ? (
        <div className="mt-4 rounded-[10px] border border-line bg-surface p-3 text-sm">
          <div className="font-semibold">On show without community footage · {tracked.length}</div>
          <p className="mt-0.5 mb-2 text-ink2 text-[12.5px]">
            Filmed from the places around them. Film again when photos of the community itself come
            in (an agent's Spotlight, a shoot).
          </p>
          <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
            {tracked.map((t) => (
              <div key={t.slug} className="py-0.5">
                {t.name}
                <span className="text-ink2">
                  {' '}
                  · {t.place} · since {t.since.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
