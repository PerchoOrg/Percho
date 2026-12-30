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
import { promptKey } from '@/lib/ai/research-versions';
import { requireReviewer } from '@/lib/auth/require-reviewer';
import { countBasic, readBasic } from '@/lib/review/basic-cards';
import {
  type QueueItem,
  readActivity,
  readBoards,
  readQueue,
  readWithoutOwnFootage,
} from '@/lib/review/boards';
import { newestResearchRun, readProduction } from '@/lib/review/production';
import { narrow, pageOf, queueHref, readParams } from '@/lib/review/queue-view';
import { readAnswers } from '@/lib/review/research';
import { readWiderResearch } from '@/lib/review/wider-research';
import { createServiceClient } from '@/lib/supabase/server';
import { unstable_cache } from 'next/cache';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BasicList } from './_components/BasicList';
import { BoardList } from './_components/BoardList';
import { PhotoReview } from './_components/PhotoReview';
import {
  FACTS_TRACK,
  MAKE_PAGE,
  MakeTabs,
  PipelineTable,
  PlaceFilter,
  PlaceTable,
  RESEARCH_TRACK,
  Standing,
  VersionsTab,
} from './_components/Production';
import { Narrow, NarrowBasic, Pages, QUEUES, ShownKinds, Tabs } from './_components/QueueHead';
import { Refresh } from './_components/Refresh';
import { ResearchList } from './_components/ResearchList';
import { WiderResearch } from './_components/WiderResearch';
import { makeWordsOf } from './make-words';
import { readReviewLang } from './read-lang';
import { type ReviewWords, wordsOf } from './words';

export const dynamic = 'force-dynamic';

/** Kept ten minutes: every target, every metro area and every stamp is read for it. */
const production = unstable_cache(
  () => readProduction(createServiceClient()),
  ['review-production', 'phase1333'],
  { revalidate: 600 },
);

function status(it: QueueItem, now: number, w: ReviewWords): { text: string; tone: string } | null {
  if (it.error) return { text: w.stopped(it.error), tone: 'text-red-700' };
  switch (it.state) {
    case 'review':
      if (it.heldBy) return { text: w.reviewing(it.heldBy), tone: 'text-amber-700' };
      if (it.heldMine) return { text: w.youReviewing, tone: 'text-amber-700' };
      return it.note ? { text: it.note, tone: 'text-amber-700' } : null;
    case 'fixing':
      return { text: w.replacing, tone: 'text-amber-700' };
    case 'rendering':
      return { text: w.passedOnMac(it.who ?? w.someone), tone: 'text-amber-700' };
    case 'live':
      return { text: w.goingOnShow, tone: 'text-green' };
    case 'show':
      return {
        text: w.shownBy(it.who ?? w.someone, w.ago(it.at, now)),
        tone: 'text-green',
      };
    case 'waiting':
      return it.note ? { text: it.note, tone: 'text-ink2' } : null;
    default:
      return null;
  }
}

function Card({ it, now, w }: { it: QueueItem; now: number; w: ReviewWords }) {
  const s = status(it, now, w);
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
          {w.levels[it.level].one}
        </span>
        {it.withoutOwnFootage ? (
          <span className="ml-1.5 rounded border border-amber-300 bg-amber-50 px-1 align-[1px] font-normal text-[11px] text-amber-800">
            {w.noOwnFootage}
          </span>
        ) : null}
      </div>
      <div className="text-[12.5px] text-ink2">
        {[it.place, w.shots(it.shots), w.boardV(it.version)].filter(Boolean).join(' · ')}
        {it.state === 'review' && it.fresh > 0 ? (
          <span className="font-semibold text-red-700"> · {w.nNew(it.fresh)}</span>
        ) : null}
      </div>
      <div className="text-[12.5px] text-ink2">
        {w.cameInAgo(w.stamp(it.cameIn), w.ago(it.cameIn, now))}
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

/** Communities with no footage of their own, under what became of them; nothing when there is none. */
function PlacesWithout({
  title,
  note,
  places,
  w,
}: {
  title: string;
  note: string;
  places: Array<{ key: string; name: string; place: string; since: string }>;
  w: ReviewWords;
}) {
  if (places.length === 0) return null;
  return (
    <div className="mt-4 rounded-[10px] border border-line bg-surface p-3 text-sm">
      <div className="font-semibold">{title}</div>
      <p className="mt-0.5 mb-2 text-ink2 text-[12.5px]">{note}</p>
      <div className="grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3">
        {places.map((p) => (
          <div key={p.key} className="py-0.5">
            {p.name}
            <span className="text-ink2">
              {' '}
              · {p.place} · {w.since(p.since.slice(0, 10))}
            </span>
          </div>
        ))}
      </div>
    </div>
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
  const [items, made, basic] = await Promise.all([
    readQueue(sb, me.id, params.view === 'cards'),
    production().catch((err) => {
      console.warn('[review] places to make not read', err);
      return null;
    }),
    countBasic(sb).catch((err) => {
      console.warn('[review] basic cards not counted', err);
      return null;
    }),
  ]);
  const basicTotal = basic && basic.area + basic.city + basic.community;
  const now = Date.now();
  const w = wordsOf(readReviewLang());

  if (params.view === 'activity') {
    const a = await readActivity(sb);
    const max = Math.max(1, ...a.reasons.map((r) => r.count));
    return (
      <>
        <Tabs on="activity" items={items} made={made} basic={basicTotal} params={params} w={w} />
        <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="space-y-4">
            <table className="w-full overflow-hidden rounded-[10px] border border-line bg-surface text-sm">
              <thead>
                <tr className="border-line border-b text-left text-ink2 text-xs">
                  <th className="px-3 py-2 font-medium">{w.thisWeek}</th>
                  <th className="px-3 py-2 font-medium">{w.boardsPassed}</th>
                  <th className="px-3 py-2 font-medium">{w.sentBack}</th>
                  <th className="px-3 py-2 font-medium">{w.putOnShow}</th>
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
                      {w.nothingThisWeek}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
            <table className="w-full overflow-hidden rounded-[10px] border border-line bg-surface text-sm">
              <tbody>
                {a.latest.map((l) => (
                  <tr
                    key={`${l.at}-${l.place}-${l.did}`}
                    className="border-line border-b last:border-0"
                  >
                    <td className="px-3 py-2">
                      {l.who} {w.did(l.did, l.shots)}
                    </td>
                    <td className="px-3 py-2">
                      {l.place}
                      {l.reasons ? (
                        <span className="text-ink2"> · {l.reasons.map(w.reason).join(', ')}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-ink2">{w.ago(l.at, now)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="rounded-[10px] border border-line bg-surface p-4">
            <div className="font-semibold text-sm">{w.whySentBack}</div>
            <div className="mt-2 space-y-1.5">
              {a.reasons.map((r) => (
                <div key={r.reason} className="flex items-center gap-2 text-sm">
                  <span className="w-40 shrink-0">{w.reason(r.reason)}</span>
                  <i
                    className="block h-2 rounded bg-green"
                    style={{ width: `${Math.round((r.count / max) * 160)}px` }}
                  />
                  <span>{r.count}</span>
                </div>
              ))}
              {a.reasons.length === 0 ? <div className="text-ink2 text-sm">{w.noneYet}</div> : null}
            </div>
            <p className="mt-3 mb-0 text-ink2 text-sm">{w.reasonsBecomeRules}</p>
          </div>
        </div>
      </>
    );
  }

  if (params.q === 'make') {
    const mw = makeWordsOf(readReviewLang());
    const data = await production();
    const tabs = (
      <Tabs on="make" items={items} made={made} basic={basicTotal} params={params} w={w} />
    );
    if (params.tab === 'versions')
      return (
        <>
          {tabs}
          <MakeTabs params={params} mw={mw} />
          <VersionsTab data={data} w={w} mw={mw} />
        </>
      );
    if (params.tab === 'pipeline')
      return (
        <>
          {tabs}
          <MakeTabs params={params} mw={mw} />
          <PipelineTable data={data} params={params} mw={mw} />
        </>
      );
    const level = params.level ?? 'community';
    const ofLevel = data.places.filter((p) => p.level === level);
    const typed = params.name?.toLowerCase();
    const inState = ofLevel.filter((p) => !params.st || p.state === params.st);
    const list = inState.filter(
      (p) =>
        (!params.city || p.city === params.city) &&
        (!typed || p.name.toLowerCase().includes(typed)),
    );
    const cut = pageOf(list, params.page, MAKE_PAGE);
    // A place's line opens its research: the prompt it was asked with and what came back.
    const opened = params.one ? ofLevel.find((p) => p.id === params.one) : undefined;
    const run = opened?.id ? await newestResearchRun(sb, level, opened.id) : null;
    const details = run && level === 'community' ? await readAnswers(sb, [run]) : new Map();
    const detail = run ? details.get(run) : undefined;
    const wider =
      run && opened?.id && level !== 'community'
        ? await readWiderResearch(sb, level, opened.id, run)
        : null;
    const stands = opened?.id ? (data.stamps[`${level}:${opened.id}`] ?? {}) : {};
    return (
      <>
        {tabs}
        <MakeTabs params={params} mw={mw} />
        <Standing data={data} params={params} mw={mw} />
        <PlaceFilter params={params} level={level} among={inState} mw={mw} />
        {opened ? (
          <div className="mb-3">
            {run && detail ? (
              <ResearchList
                items={[
                  {
                    id: run,
                    name: opened.name,
                    city: opened.city,
                    since: detail.since,
                    key: promptKey(detail.prompt),
                  },
                ]}
                details={details}
                now={now}
                w={w}
              />
            ) : wider ? (
              <WiderResearch
                name={opened.name}
                version={stands[RESEARCH_TRACK[level]]}
                research={wider}
                factsAsked={stands[FACTS_TRACK[level]] !== undefined}
                now={now}
                w={w}
                mw={mw}
              />
            ) : (
              <div className="rounded-[10px] border border-line bg-surface px-3 py-3 text-ink2 text-sm">
                {mw.noResearch}
              </div>
            )}
            <Link
              href={queueHref(params, { one: undefined, page: params.page })}
              className="text-[13px] text-green underline"
            >
              {mw.close}
            </Link>
          </div>
        ) : null}
        {list.length === 0 ? (
          <div className="rounded-[10px] border border-line bg-surface px-3 py-6 text-center text-ink2 text-sm">
            {w.nothingHere}
          </div>
        ) : (
          <PlaceTable places={cut.items} data={data} params={params} mw={mw} />
        )}
        <Pages params={params} page={cut.page} pages={cut.pages} total={list.length} w={w} />
      </>
    );
  }

  const queue = QUEUES.find((q) => q.key === params.q) ?? QUEUES[0];
  const tracked = queue?.key === 'waiting' ? await readWithoutOwnFootage(sb) : [];
  const stopped = queue?.key === 'waiting' ? (made?.stopped ?? []) : [];
  const inQueue = items.filter((i) => queue?.states.includes(i.state));
  const shownKinds =
    queue?.key === 'show' ? (
      <ShownKinds params={params} films={inQueue.length} basic={basicTotal} w={w} />
    ) : null;
  if (queue?.key === 'show' && basic && params.of === 'basic') {
    const cut = await readBasic(sb, params);
    return (
      <>
        <Tabs on="show" items={items} made={made} basic={basicTotal} params={params} w={w} />
        {shownKinds}
        <NarrowBasic params={params} counts={basic} w={w} />
        {cut.places.length === 0 ? (
          <div className="rounded-[10px] border border-line bg-surface px-3 py-6 text-center text-ink2 text-sm">
            {w.nothingHere}
          </div>
        ) : (
          <BasicList places={cut.places} />
        )}
        <Pages params={params} page={cut.page} pages={cut.pages} total={cut.total} w={w} />
      </>
    );
  }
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
          readReviewLang() === 'zh',
        )
      : [];
  return (
    <>
      {/* A page being judged keeps still; everything else follows the Mac. */}
      {params.view === 'list' && queue?.key === 'review' ? null : <Refresh />}
      <Tabs
        on={queue?.key ?? 'review'}
        items={items}
        made={made}
        basic={basicTotal}
        params={params}
        w={w}
      />
      {shownKinds}
      <Narrow params={params} inQueue={inQueue} w={w} />
      <PlacesWithout
        title={w.stoppedPlaces(stopped.length)}
        note={w.stoppedNote}
        places={stopped.map((s) => ({ ...s, key: s.id, place: s.city }))}
        w={w}
      />
      {list.length === 0 ? (
        stopped.length > 0 ? null : (
          <div className="rounded-[10px] border border-line bg-surface px-3 py-6 text-center text-ink2 text-sm">
            {w.nothingHere}
          </div>
        )
      ) : params.view === 'list' ? (
        <>
          {queue?.key === 'review' ? (
            <PhotoReview boards={boards} now={now} />
          ) : (
            <BoardList boards={boards} now={now} />
          )}
          <Pages params={params} page={cut.page} pages={cut.pages} total={list.length} w={w} />
          {/* The bar that answers for a page of photos lies over the foot of it. */}
          {queue?.key === 'review' ? <div className="h-20" /> : null}
        </>
      ) : (
        <div className="grid items-start gap-x-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {list.map((it) => (
            <Card key={it.id} it={it} now={now} w={w} />
          ))}
        </div>
      )}
      <PlacesWithout
        title={w.noFootageFilms(tracked.length)}
        note={w.noFootageNote}
        places={tracked.map((t) => ({ ...t, key: t.slug }))}
        w={w}
      />
    </>
  );
}
