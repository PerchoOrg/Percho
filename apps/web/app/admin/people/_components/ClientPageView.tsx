/**
 * What one client did on their page (phase1063.9; owner: 「后台页面」; every
 * agent's lists since phase1266): when it was opened and on how many days,
 * each place's tour, homes and answer, and every act in the order it happened.
 *
 * Who did it (phase1071): an act names the browser it came from, shown as a
 * letter that is the same on every page — a client holds one link, so a
 * letter on several is one of ours, or the agent's. And each card says
 * whether it came on screen, once a visit has told it.
 */
import type { ClientPage } from '@/lib/picks/pages-read';
import Link from 'next/link';
import { Card, Table, Tiles } from './parts';
import { when } from './words';

/** One letter a browser, in the order they first appeared anywhere, and how many pages each has been on. */
function browsersAcross(pages: readonly ClientPage[]) {
  const letter = new Map<string, string>();
  const on = new Map<string, number>();
  const acts = pages
    .flatMap((p) => p.read.timeline)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  for (const { browser } of acts) {
    if (!browser || letter.has(browser)) continue;
    const n = letter.size;
    letter.set(browser, n < 26 ? String.fromCharCode(65 + n) : `#${n + 1}`);
  }
  for (const p of pages) for (const b of p.read.browsers) on.set(b, (on.get(b) ?? 0) + 1);
  return { letter, on };
}

export function ClientPageView({
  page,
  all,
  waiting,
}: {
  page: ClientPage;
  /** Every page, to know a browser seen on others too. */
  all: ClientPage[];
  /** Communities on it that have no film yet, and so are not shown to the client. */
  waiting: number;
}) {
  const { read } = page;
  const { letter, on } = browsersAcross(all);
  const browsers = read.browsers.map((b) => {
    const others = (on.get(b) ?? 1) - 1;
    return `${letter.get(b)}${others > 0 ? ` (also on ${others} other ${others === 1 ? 'page' : 'pages'})` : ''}`;
  });
  const stands = page.closed
    ? 'Closed'
    : page.draft
      ? 'Draft — not with the client'
      : 'With the client';
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="m-0 font-semibold text-xl">{page.client}</h1>
        <span className="text-ink2 text-sm">
          from{' '}
          <Link href={`/admin/people/agent/${page.agent.slug}`} className="text-green underline">
            {page.agent.name}
          </Link>{' '}
          · {stands}
          {page.brief ? ' · made to order' : ''}
        </span>
        <a
          href={`/p/${page.code}?preview=1`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto text-green text-sm underline"
        >
          Open the page ↗
        </a>
      </div>
      <p className="m-0 text-sm">
        {read.firstOpen
          ? `First opened ${when(read.firstOpen)} · ${read.opens} ${read.opens === 1 ? 'visit' : 'visits'} on ${read.days.join(', ')}${read.cameBack ? ' — came back' : ''}${read.lastAct ? ` · last seen ${when(read.lastAct)}` : ''}`
          : page.openedAt
            ? `Opened ${when(page.openedAt)}. What was done on a page is on record from Dec 18; before that, only the answers.`
            : 'Not opened yet.'}
        {waiting > 0
          ? ` · ${waiting} ${waiting === 1 ? 'community is' : 'communities are'} waiting for a film`
          : ''}
      </p>
      <Tiles
        tiles={[
          {
            label: 'Tours played',
            value: `${read.played} of ${read.places.length}`,
            sub: `${read.watchedHalf} past half`,
          },
          {
            label: 'Homes opened',
            value: read.places.reduce((n, p) => n + p.homes, 0),
            sub: `in ${read.places.filter((p) => p.homes > 0).length} places`,
          },
          {
            label: 'Answers',
            value: `${read.liked} · ${read.maybe} · ${read.passed}`,
            sub: 'liked · maybe · passed',
          },
          { label: 'Notes', value: read.notes, sub: 'written on places' },
          { label: 'Map', value: read.mapOpened ? 'Opened' : 'No', sub: 'of the places' },
          page.brief
            ? {
                label: 'Shortlist',
                value: read.sentAt ? 'Sent' : 'Not sent',
                sub: read.sentAt
                  ? `${when(read.sentAt)}${read.changedSince ? ' · answers changed since' : ''}`
                  : 'only on a page made to order',
              }
            : { label: 'Visits', value: read.opens, sub: `on ${read.days.length} days` },
        ]}
      />
      <Card title="Place by place">
        <Table
          empty="No place on it."
          head={['#', 'Place', 'City', 'On screen', 'Tour', 'Homes', 'Answer', 'Note']}
          rows={read.places.map((place, i) => ({
            key: place.id,
            cells: [
              i + 1,
              <span key="n" className="font-medium">
                {place.name}
              </span>,
              <span key="c" className="text-ink2">
                {page.cityOf.get(place.id)}
              </span>,
              // "No" only once a visit has told what came on screen.
              place.seen ? 'Yes' : read.seenTold ? 'No' : '—',
              place.watched === 90
                ? 'To the end'
                : place.watched > 0
                  ? `${place.watched}%`
                  : place.played
                    ? 'Started'
                    : '—',
              place.homes > 0 ? `${place.homes} opened` : place.homesSeen ? 'List opened' : '—',
              place.answer === 'like'
                ? '♥ Liked'
                : place.answer === 'maybe'
                  ? 'Maybe'
                  : place.answer === 'pass'
                    ? `✕ Not for us${place.reason ? ` · ${place.reason}` : ''}`
                    : '—',
              place.note ? `“${place.note}”` : '',
            ],
          }))}
        />
      </Card>
      <Card
        title="Everything they did, in order"
        note={
          browsers.length > 0
            ? `Browsers: ${browsers.join(' · ')}. A client holds one link, so a letter on several pages is one of ours or the agent’s. No letter is the app, or a visit before Dec 20.`
            : undefined
        }
      >
        {read.timeline.length === 0 ? (
          <p className="m-0 text-ink2 text-sm">Nothing on record.</p>
        ) : (
          <ol className="m-0 list-none space-y-0.5 p-0 text-sm">
            {read.timeline.map((t, i) => (
              <li key={`${t.at}-${i}`} className="flex gap-3">
                <span className="w-[132px] shrink-0 text-ink2 tabular-nums">{when(t.at)}</span>
                <span className="w-[22px] shrink-0 font-semibold text-ink2">
                  {t.browser ? letter.get(t.browser) : ''}
                </span>
                <span>{t.text}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
