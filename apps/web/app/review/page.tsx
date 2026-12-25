/**
 * The review queue (phase1032): every open storyboard by where it stands —
 * to review, being fixed, rendering, on show (all of them since phase1070) — one
 * queue at a time (`?q=`, count tiles on top; phase1039), and
 * `?view=activity`: who did what this week and why shots were sent back.
 *
 * Since phase1264 it opens as a list, ten boards a page: To review as a page
 * of photos judged on the spot (`PhotoReview`), the rest with their photos
 * and lines (`BoardList`); `?view=cards` is the grid it was. Either way it narrows to a level (metro area, city, community), a
 * city or a name, and says when each board came in (`queue-view.ts`).
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import {
  type QueueItem,
  readActivity,
  readBoards,
  readQueue,
  readWithoutOwnFootage,
} from '@/lib/review/boards';
import { LEVEL_WORDS, ago, narrow, pageOf, readParams, stamp } from '@/lib/review/queue-view';
import { createServiceClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BoardList } from './_components/BoardList';
import { PhotoReview } from './_components/PhotoReview';
import { Narrow, Pages, QUEUES, Tabs } from './_components/QueueHead';
import { Refresh } from './_components/Refresh';

export const dynamic = 'force-dynamic';

function status(it: QueueItem, now: number): { text: string; tone: string } | null {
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
      return {
        text: `Put on show by ${it.who ?? 'someone'} · ${ago(it.at, now)}`,
        tone: 'text-green',
      };
    case 'waiting':
      return it.note ? { text: it.note, tone: 'text-ink2' } : null;
    default:
      return null;
  }
}

function Card({ it, now }: { it: QueueItem; now: number }) {
  const s = status(it, now);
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
        <span className="ml-1.5 rounded border border-line px-1 align-[1px] font-normal text-[11px] text-ink2">
          {LEVEL_WORDS[it.level].one}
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
      <div className="text-[12.5px] text-ink2">
        Came in {stamp(it.cameIn)} · {ago(it.cameIn, now)}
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

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await requireReviewer();
  if (!me) redirect('/auth/continue?redirect=%2Freview');
  const sb = createServiceClient();
  const params = readParams(await searchParams);
  const items = await readQueue(sb, me.id, params.view === 'cards');
  const now = Date.now();

  if (params.view === 'activity') {
    const a = await readActivity(sb);
    const max = Math.max(1, ...a.reasons.map((r) => r.count));
    return (
      <>
        <Tabs on="activity" items={items} params={params} />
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
                    <td className="px-3 py-2 text-ink2">{ago(l.at, now)}</td>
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
  const inQueue = items.filter((i) => queue?.states.includes(i.state));
  const list = narrow(
    inQueue.map((i) => ({ ...i, since: i.state === 'show' ? i.at : i.cameIn })),
    params,
  );
  const cut = pageOf(list, params.page);
  const boards =
    params.view === 'list'
      ? await readBoards(
          sb,
          cut.items.map((i) => i.id),
          me.id,
        )
      : [];
  return (
    <>
      {/* A page being judged keeps still; everything else follows the Mac. */}
      {params.view === 'list' && queue?.key === 'review' ? null : <Refresh />}
      <Tabs on={queue?.key ?? 'review'} items={items} params={params} />
      <Narrow params={params} inQueue={inQueue} />
      {list.length === 0 ? (
        <div className="rounded-[10px] border border-line bg-surface px-3 py-6 text-center text-ink2 text-sm">
          Nothing here right now.
        </div>
      ) : params.view === 'list' ? (
        <>
          {queue?.key === 'review' ? (
            <PhotoReview boards={boards} now={now} />
          ) : (
            <BoardList boards={boards} now={now} />
          )}
          <Pages params={params} page={cut.page} pages={cut.pages} total={list.length} />
          {/* The bar that answers for a page of photos lies over the foot of it. */}
          {queue?.key === 'review' ? <div className="h-20" /> : null}
        </>
      ) : (
        <div className="grid items-start gap-x-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((it) => (
            <Card key={it.id} it={it} now={now} />
          ))}
        </div>
      )}
      {tracked.length > 0 ? (
        <div className="mt-4 rounded-[10px] border border-line bg-surface p-3 text-sm">
          <div className="font-semibold">Films without community footage · {tracked.length}</div>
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
