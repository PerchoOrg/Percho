/**
 * The review queue (phase1032): every open storyboard by where it stands —
 * to review, being fixed, rendering, to watch, on show this week — and
 * `?view=activity`: who did what this week and why shots were sent back.
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import { type QueueItem, readActivity, readQueue } from '@/lib/review/boards';
import { createServiceClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Refresh } from './_components/Refresh';

export const dynamic = 'force-dynamic';

const COLUMNS: Array<{ title: string; states: QueueItem['state'][] }> = [
  { title: 'To review', states: ['review'] },
  { title: 'Fixing', states: ['fixing'] },
  { title: 'Rendering', states: ['rendering'] },
  { title: 'To watch', states: ['watch'] },
  { title: 'On show', states: ['live', 'show'] },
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
    case 'watch':
      return { text: `Passed by ${it.who ?? 'someone'} · cut ready`, tone: 'text-amber-700' };
    case 'live':
      return { text: 'Going on show…', tone: 'text-green' };
    case 'show':
      return { text: `Put on show by ${it.who ?? 'someone'} · ${ago(it.at)}`, tone: 'text-green' };
    default:
      return null;
  }
}

function Card({ it }: { it: QueueItem }) {
  const s = status(it);
  const open = (it.state === 'review' && !it.heldBy) || it.state === 'watch' || Boolean(it.error);
  const body = (
    <>
      {it.stream && it.state !== 'review' ? (
        <img
          src={`https://videodelivery.net/${it.stream}/thumbnails/thumbnail.jpg?time=6s&height=320`}
          alt=""
          className="mb-2 aspect-video w-full rounded object-cover"
        />
      ) : (
        <div className="mb-2 grid grid-cols-4 gap-0.5">
          {it.thumbs.map((src) => (
            <img
              key={src}
              src={src}
              alt=""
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

function Tabs({ on, waiting }: { on: 'queue' | 'activity'; waiting: number }) {
  const pill = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm ${active ? 'border-green bg-green text-white' : 'border-line bg-surface text-ink2'}`;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5">
      <Link href="/review" className={pill(on === 'queue')}>
        Queue · {waiting} waiting
      </Link>
      <Link href="/review?view=activity" className={pill(on === 'activity')}>
        Activity
      </Link>
    </div>
  );
}

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const me = await requireReviewer();
  if (!me) redirect('/auth/continue?redirect=%2Freview');
  const sb = createServiceClient();
  const items = await readQueue(sb, me.id);
  const waiting = items.filter((i) => i.state === 'review' && !i.heldBy).length;

  if ((await searchParams).view === 'activity') {
    const a = await readActivity(sb);
    const max = Math.max(1, ...a.reasons.map((r) => r.count));
    return (
      <>
        <Tabs on="activity" waiting={waiting} />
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

  return (
    <>
      <Refresh />
      <Tabs on="queue" waiting={waiting} />
      <div className="grid items-start gap-3 md:grid-cols-5">
        {COLUMNS.map((col) => {
          const list = items.filter((i) => col.states.includes(i.state));
          return (
            <div key={col.title}>
              <h3 className="mb-2 flex justify-between font-semibold text-[13px] text-ink2">
                {col.title}
                <span className="font-normal">{list.length}</span>
              </h3>
              {list.map((it) => (
                <Card key={it.id} it={it} />
              ))}
              {list.length === 0 ? (
                <div className="px-0.5 text-[12.5px] text-ink2">Nothing here.</div>
              ) : null}
            </div>
          );
        })}
      </div>
    </>
  );
}
