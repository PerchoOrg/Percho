/**
 * Every page an agent sent a client (phase1266; owner 2026-12-24: 「buyer
 * pages 可以generalize 吗」): how far clients get with them, which places they
 * went for and why they passed, one agent's or everybody's; then the pages, a
 * row each that opens on everything its client did.
 */
import {
  type ClientPage,
  PAGE_STEPS,
  type PageStep,
  did,
  placesAcross,
} from '@/lib/picks/pages-read';
import { tallyOf } from '@/lib/usage/people';
import Link from 'next/link';
import { z } from 'zod';
import { Bars, Card, Table } from './parts';
import { day, when } from './words';

const STEP_KEYS = PAGE_STEPS.map((s) => s.key) as [PageStep, ...PageStep[]];
export const pagesParams = z.object({
  agent: z.string().trim().min(1).max(120).optional().catch(undefined),
  step: z.enum(STEP_KEYS).optional().catch(undefined),
});
type Params = z.infer<typeof pagesParams>;

export function ClientPagesOverview({ pages, params }: { pages: ClientPage[]; params: Params }) {
  const href = (over: Partial<Params>) => {
    const next = { ...params, ...over };
    const q = new URLSearchParams();
    if (next.agent) q.set('agent', next.agent);
    if (next.step) q.set('step', next.step);
    const qs = q.toString();
    return `/admin/people/pages${qs ? `?${qs}` : ''}`;
  };
  const agents = tallyOf(pages.map((p) => p.agent.slug)).flatMap(([slug, n]) => {
    const agent = pages.find((p) => p.agent.slug === slug)?.agent;
    return agent ? [{ ...agent, n }] : [];
  });
  // The demo account's pages are ours to try things on: under its name, not in the counts.
  const real = pages.filter((p) => !p.agent.demo);
  const scope = params.agent ? pages.filter((p) => p.agent.slug === params.agent) : real;
  const sent = scope.filter((p) => !p.draft);
  const list = params.step ? scope.filter((p) => did(p, params.step as PageStep)) : scope;
  const across = placesAcross(sent);
  const reasons = tallyOf(sent.flatMap((p) => p.read.places.map((x) => x.reason)));
  const sum = (f: (p: ClientPage) => number) => sent.reduce((n, p) => n + f(p), 0);
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-[13px] ${on ? 'border-green bg-green text-white' : 'border-line bg-surface hover:border-green'}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link href={href({ agent: undefined })} className={chip(!params.agent)}>
          Every agent {real.length}
        </Link>
        {agents.map((a) => (
          <Link
            key={a.slug}
            href={href({ agent: a.slug })}
            className={chip(params.agent === a.slug)}
          >
            {a.name} {a.n}
            {a.demo ? ' · demo' : ''}
          </Link>
        ))}
        <span className="ml-1 text-muted text-xs">
          An agent’s preview is not counted; their own tap on the link is.
        </span>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="How far clients get" note="Each step on its own. Tap one for the pages.">
          <Bars
            of={sent.length}
            rows={PAGE_STEPS.map((s) => ({
              label: s.words,
              n: sent.filter((p) => did(p, s.key)).length,
              href: `${href({ step: params.step === s.key ? undefined : s.key })}#pages`,
              on: params.step === s.key,
            }))}
          />
        </Card>
        <Card title="What they answered" note="On places, across these pages.">
          <Bars
            rows={[
              { label: '♥ Liked', n: sum((p) => p.read.liked) },
              { label: 'Maybe', n: sum((p) => p.read.maybe) },
              { label: '✕ Passed', n: sum((p) => p.read.passed) },
              { label: 'Wrote a note', n: sum((p) => p.read.notes) },
            ]}
          />
          {reasons.length > 0 ? (
            <div className="mt-3">
              <p className="mt-0 mb-1 text-ink2 text-xs">Why they passed</p>
              <Bars rows={reasons.map(([label, n]) => ({ label, n }))} />
            </div>
          ) : null}
        </Card>
      </div>
      <Card
        title="Places clients went for"
        note="Liked first, then by the homes opened, then by who played the tour. A place nobody touched is left out."
      >
        <Table
          head={['Place', 'City', 'On pages', 'Tour played', 'Homes opened', 'Liked', 'Passed']}
          rows={across.slice(0, 12).map((p) => ({
            key: p.id,
            cells: [
              <span key="n" className="font-medium">
                {p.name}
              </span>,
              <span key="c" className="text-ink2">
                {p.city}
              </span>,
              p.pages,
              p.played || '',
              p.homes || '',
              p.liked || '',
              p.passed || '',
            ],
          }))}
        />
      </Card>
      <section id="pages" className="scroll-mt-16 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-semibold text-[13px]">
            {list.length} {list.length === 1 ? 'page' : 'pages'}
          </h2>
          {params.step ? (
            <Link
              href={`${href({ step: undefined })}#pages`}
              className="rounded-full bg-green px-3 py-0.5 text-[13px] text-white"
            >
              {PAGE_STEPS.find((s) => s.key === params.step)?.words} ×
            </Link>
          ) : null}
        </div>
        <Table
          empty="None."
          head={[
            'Client',
            'Agent',
            'Sent',
            'Opened',
            'Visits',
            'Tours played',
            'Homes opened',
            '♥ · maybe · ✕',
            'Last seen',
          ]}
          rows={list.map((p) => ({
            key: p.id,
            cells: [
              <span key="n">
                <Link
                  href={`/admin/people/pages/${p.id}`}
                  className="font-medium text-green hover:underline"
                >
                  {p.client}
                </Link>
                {p.brief ? <span className="ml-1.5 text-muted text-xs">made to order</span> : null}
              </span>,
              p.agent.name,
              p.draft ? 'Draft' : day(p.sentAt),
              p.openedAt ? day(p.openedAt) : p.draft ? '' : 'Not yet',
              p.read.opens
                ? `${p.read.opens}${p.read.cameBack ? ` on ${p.read.days.length} days` : ''}`
                : '',
              p.read.played ? `${p.read.played} of ${p.read.places.length}` : '',
              p.read.places.reduce((n, x) => n + x.homes, 0) || '',
              p.read.liked + p.read.maybe + p.read.passed > 0
                ? `${p.read.liked} · ${p.read.maybe} · ${p.read.passed}`
                : '',
              p.read.lastAct ? when(p.read.lastAct) : '',
            ],
          }))}
        />
      </section>
    </div>
  );
}
