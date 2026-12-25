/**
 * /admin/people/pages — what each buyer did with the page made for them
 * (phase1063.9; owner: 「后台页面」; at `/admin/picks` until phase1264). One block a page: when it was opened and
 * on how many days, each community's tour, homes and answer, whether the
 * shortlist was sent, and under it every act in the order it happened.
 *
 * Only lists that hold a brief are here — the pages made for one buyer
 * (`scripts/admin/buyer-brief.ts --page`). The agent's own preview records
 * nothing, so everything on this page was done by whoever held the link.
 * What is counted and how is `lib/picks/readout.ts`.
 *
 * Who that was (phase1071): each act names the browser it came from, shown
 * here as a letter that is the same on every page — a buyer holds one link, so
 * a letter on several buyers' pages is one of ours. And each card says whether
 * it came on screen, once a visit has told it.
 *
 * requireAdmin() runs in the layout and again here; the service-role client
 * reads, since the picks tables have no policies.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { type Readout, readout } from '@/lib/picks/readout';
import { communityTiles } from '@/lib/picks/server';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { USAGE_TIME_ZONE } from '@/lib/usage/summary';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const SHOWN = 100;
/** `.in()` of a few hundred uuids fails silently; stay well under. */
const ID_BATCH = 100;

const when = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('en-US', {
  timeZone: USAGE_TIME_ZONE,
  month: 'short',
  day: 'numeric',
});
const at = (iso: string) => when.format(new Date(iso));

type EventRow = {
  pick_id: string;
  at: string;
  kind: string;
  place_id: string | null;
  detail: unknown;
};

function batches<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += ID_BATCH) out.push(items.slice(i, i + ID_BATCH));
  return out;
}

export default async function AdminPicksPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Fpages');

  const sb = createUncachedServiceClient();
  const { data: picks, error } = await sb
    .from('community_picks')
    .select(
      'id, code, agent_id, client_name, title, draft, community_ids, created_at, closed_at, answered_at',
    )
    .not('brief', 'is', null)
    .order('created_at', { ascending: false })
    .limit(SHOWN);
  if (error) throw new Error(`community_picks read failed: ${error.message}`);
  const lists = picks ?? [];
  const pickIds = lists.map((p) => p.id);
  const communityIds = [...new Set(lists.flatMap((p) => p.community_ids))];

  const [agents, tiles, reactions, events] = await Promise.all([
    sb
      .from('agents')
      .select('id, name')
      .in('id', [...new Set(lists.map((p) => p.agent_id))]),
    communityTiles(communityIds),
    Promise.all(
      batches(pickIds).map((ids) =>
        sb
          .from('community_pick_reactions')
          .select('pick_id, community_id, verdict, pass_reason, note')
          .in('pick_id', ids),
      ),
    ),
    Promise.all(
      batches(pickIds).map((ids) =>
        readAllPages<EventRow>((from, to) =>
          sb
            .from('community_pick_events')
            .select('pick_id, at, kind, place_id, detail')
            .in('pick_id', ids)
            .order('id')
            .range(from, to),
        ),
      ),
    ),
  ]);
  if (agents.error) throw new Error(`agents read failed: ${agents.error.message}`);
  const agentName = new Map((agents.data ?? []).map((a) => [a.id, a.name]));
  // A community is on a page once it has a film; one still waiting is not.
  const tileOf = new Map(tiles.map((t) => [t.id, t]));
  const allReactions = reactions.flatMap((r) => r.data ?? []);
  const allEvents = events.flat();

  const pages = lists.map((p) => {
    const onPage = p.community_ids.flatMap((id) => tileOf.get(id) ?? []);
    return {
      pick: p,
      agent: agentName.get(p.agent_id) ?? 'An agent',
      waiting: p.community_ids.length - onPage.length,
      read: readout({
        places: onPage.map((t) => ({ id: t.id, name: t.name })),
        reactions: allReactions
          .filter((r) => r.pick_id === p.id)
          .map((r) => ({
            placeId: r.community_id,
            verdict: r.verdict,
            passReason: r.pass_reason,
            note: r.note,
          })),
        events: allEvents
          .filter((e) => e.pick_id === p.id)
          .map((e) => ({
            at: e.at,
            kind: e.kind,
            placeId: e.place_id,
            detail:
              e.detail && typeof e.detail === 'object' && !Array.isArray(e.detail)
                ? (e.detail as Record<string, unknown>)
                : null,
          })),
        dayOf: (iso) => day.format(new Date(iso)),
      }),
    };
  });

  // One letter a browser, in the order they first appeared anywhere, and the
  // pages each has been on.
  const letterOf = new Map<string, string>();
  const pagesOn = new Map<string, number>();
  const everyAct = pages
    .flatMap((p) => p.read.timeline)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const act of everyAct) {
    if (act.browser && !letterOf.has(act.browser)) {
      const n = letterOf.size;
      letterOf.set(act.browser, n < 26 ? String.fromCharCode(65 + n) : `#${n + 1}`);
    }
  }
  for (const p of pages) {
    for (const b of p.read.browsers) pagesOn.set(b, (pagesOn.get(b) ?? 0) + 1);
  }
  const browserWords = (b: string) => {
    const others = (pagesOn.get(b) ?? 1) - 1;
    return `${letterOf.get(b)}${others > 0 ? ` (also on ${others} other ${others === 1 ? 'page' : 'pages'})` : ''}`;
  };

  const out = pages.filter((p) => !p.pick.draft);
  const count = (test: (r: Readout) => boolean) => out.filter((p) => test(p.read)).length;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-ink2 text-sm">
          {pages.length} made · {out.length} with the buyer. Of those: {count((r) => r.opens > 0)}{' '}
          opened · {count((r) => r.played > 0)} played a tour ·{' '}
          {count((r) => r.liked + r.maybe + r.passed > 0)} answered · {count((r) => r.cameBack)}{' '}
          came back another day · {count((r) => r.sentAt !== null)} sent their shortlist. Times are
          Eastern; an agent’s preview is not counted.
        </p>
        <p className="text-ink2 text-sm">
          A letter is one browser, the same letter on every page: a buyer holds one link, so a
          letter on several pages is one of ours. No letter is the app, or a visit before Dec 20.
        </p>
      </div>
      {pages.length === 0 ? <p className="text-ink2 text-sm">No buyer pages yet.</p> : null}
      {pages.map(({ pick, agent, waiting, read }) => (
        <section
          key={pick.id}
          id={`list-${pick.id}`}
          className="scroll-mt-16 overflow-hidden rounded-2xl border border-line bg-surface"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line border-b px-4 py-3">
            <h2 className="font-semibold text-base text-ink">{pick.client_name}</h2>
            <span className="text-ink2 text-sm">from {agent}</span>
            <span
              className={`rounded-full px-2 py-0.5 font-semibold text-xs ${
                pick.closed_at
                  ? 'bg-neutral-100 text-neutral-600'
                  : pick.draft
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {pick.closed_at
                ? 'Closed'
                : pick.draft
                  ? 'Draft — not with the buyer'
                  : 'With the buyer'}
            </span>
            <a
              href={`/p/${pick.code}?preview=1`}
              target="_blank"
              rel="noreferrer"
              className="ml-auto font-medium text-ink text-sm underline-offset-2 hover:underline"
            >
              Open the page ↗
            </a>
          </div>

          <div className="space-y-3 px-4 py-3">
            <p className="text-ink text-sm">
              {read.firstOpen
                ? `First opened ${at(read.firstOpen)} · ${read.opens} ${read.opens === 1 ? 'visit' : 'visits'} on ${read.days.join(', ')}${read.cameBack ? ' — came back' : ''}${read.lastAct ? ` · last seen ${at(read.lastAct)}` : ''}`
                : 'Not opened yet.'}
              {waiting > 0
                ? ` · ${waiting} ${waiting === 1 ? 'community is' : 'communities are'} waiting for a film`
                : ''}
            </p>
            {read.browsers.length > 0 ? (
              <p className="text-ink2 text-sm">
                {read.browsers.length === 1 ? 'Browser' : 'Browsers'}:{' '}
                {read.browsers.map(browserWords).join(' · ')}
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <Stat
                value={`${read.played} of ${read.places.length}`}
                label={`tours played · ${read.watchedHalf} past half`}
              />
              <Stat
                value={`${read.liked} · ${read.maybe} · ${read.passed}`}
                label="liked · maybe · not for us"
              />
              <Stat value={`${read.notes}`} label={read.notes === 1 ? 'note' : 'notes'} />
              <Stat value={read.mapOpened ? 'Yes' : 'No'} label="opened the map" />
              <Stat
                value={read.sentAt ? at(read.sentAt) : 'Not sent'}
                label={
                  read.sentAt
                    ? read.changedSince
                      ? 'shortlist sent · answers changed since'
                      : 'shortlist sent'
                    : 'shortlist'
                }
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-ink2 text-xs">
                  <tr>
                    <th className="py-1 pr-3 font-medium">#</th>
                    <th className="py-1 pr-3 font-medium">Community</th>
                    <th className="py-1 pr-3 font-medium">On screen</th>
                    <th className="py-1 pr-3 font-medium">Tour</th>
                    <th className="py-1 pr-3 font-medium">Homes</th>
                    <th className="py-1 pr-3 font-medium">Answer</th>
                    <th className="py-1 font-medium">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {read.places.map((place, i) => (
                    <tr key={place.id}>
                      <td className="py-1.5 pr-3 text-ink2">{i + 1}</td>
                      <td className="py-1.5 pr-3 font-medium text-ink">{place.name}</td>
                      {/* "No" only once a visit has told what came on screen. */}
                      <td className="py-1.5 pr-3 text-ink">
                        {place.seen ? 'Yes' : read.seenTold ? 'No' : '—'}
                      </td>
                      <td className="py-1.5 pr-3 text-ink">
                        {place.watched === 90
                          ? 'To the end'
                          : place.watched > 0
                            ? `${place.watched}%`
                            : place.played
                              ? 'Started'
                              : '—'}
                      </td>
                      <td className="py-1.5 pr-3 text-ink">
                        {place.homes > 0
                          ? `${place.homes} opened`
                          : place.homesSeen
                            ? 'List opened'
                            : '—'}
                      </td>
                      <td className="py-1.5 pr-3 text-ink">
                        {place.answer === 'like'
                          ? '♥ Liked'
                          : place.answer === 'maybe'
                            ? 'Maybe'
                            : place.answer === 'pass'
                              ? `✕ Not for us${place.reason ? ` · ${place.reason}` : ''}`
                              : '—'}
                      </td>
                      <td className="py-1.5 text-ink2">{place.note ? `“${place.note}”` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {read.timeline.length > 0 ? (
              <details open={read.timeline.length <= 40}>
                <summary className="cursor-pointer font-medium text-ink text-sm">
                  Everything they did, in order ({read.timeline.length})
                </summary>
                <ol className="mt-2 space-y-0.5 text-sm">
                  {read.timeline.map((t, i) => (
                    <li key={`${t.at}-${i}`} className="flex gap-3">
                      <span className="w-[132px] shrink-0 text-ink2 tabular-nums">{at(t.at)}</span>
                      <span className="w-[22px] shrink-0 font-semibold text-ink2">
                        {t.browser ? letterOf.get(t.browser) : ''}
                      </span>
                      <span className="text-ink">{t.text}</span>
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl border border-line px-3 py-2">
      <p className="font-semibold text-ink text-sm">{value}</p>
      <p className="text-ink2 text-xs">{label}</p>
    </div>
  );
}
