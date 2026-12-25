/**
 * The buyers together (phase1264): how far they get, what they say
 * they want, which places hold them and where the ones who never came back
 * stopped; then the people themselves. Any line of the first part opens the
 * people behind it, and a person opens on everything they did.
 *
 * The Dashboard has the totals over time; here every figure is a count of
 * people with a list under it.
 */
import { STEPS, furthest, lastScreen, placesThatHeld, searches, tallyOf } from '@/lib/usage/people';
import type { BuyerRow } from '@/lib/usage/people-read';
import { median } from '@/lib/usage/summary';
import Link from 'next/link';
import { z } from 'zod';
import { Bars, Card, Stretch, Table, Tiles } from './parts';
import { called, day, minutes, when } from './words';

const SHOWN = 200;

const text = z.string().trim().min(1).max(120).optional().catch(undefined);
export const buyersParams = z.object({
  days: z.coerce.number().int().min(1).max(90).catch(30),
  team: z.enum(['0', '1']).catch('0'),
  step: z
    .enum(['came', 'watched', 'opened', 'searched', 'kept', 'joined', 'asked'])
    .optional()
    .catch(undefined),
  why: text,
  budget: text,
  stopped: text,
  place: text,
  q: text,
  sort: z.enum(['last', 'minutes', 'films']).catch('last'),
});
type Params = z.infer<typeof buyersParams>;
/** One of these at a time narrows the list. */
const NARROWING = ['step', 'why', 'budget', 'stopped', 'place', 'q'] as const;

/** Somebody who used it on one day, and that day is not today or yesterday. */
const left = (p: BuyerRow, now: number) =>
  p.days.length === 1 && now - Date.parse(p.last) > 2 * 86_400_000;

function holds(p: BuyerRow, q: string): boolean {
  const typed = q.toLowerCase();
  return [
    p.name,
    p.email,
    p.key,
    ...p.interests.flatMap((i) => [i.place.name, i.place.city]),
    ...searches(p.rows).map((s) => s.q),
  ].some((w) => w?.toLowerCase().includes(typed));
}

export function BuyersOverview({ people, params }: { people: BuyerRow[]; params: Params }) {
  const showTeam = params.team === '1';
  const now = Date.now();

  const href = (over: Partial<Params>) => {
    const next = { ...params, ...over };
    const q = new URLSearchParams();
    if (next.days !== 30) q.set('days', String(next.days));
    if (next.team === '1') q.set('team', '1');
    if (next.sort !== 'last') q.set('sort', next.sort);
    for (const k of NARROWING) {
      const v = next[k];
      if (v) q.set(k, v);
    }
    const qs = q.toString();
    return `/admin/people${qs ? `?${qs}` : ''}`;
  };
  const cleared = Object.fromEntries(NARROWING.map((k) => [k, undefined])) as Partial<Params>;
  /** The people behind a line; the same line again lets go of it. */
  const only = (k: (typeof NARROWING)[number], v: string) =>
    `${href({ ...cleared, [k]: params[k] === v ? undefined : v })}#people`;

  const gone = people.filter((p) => left(p, now));
  const held = placesThatHeld(people);
  const back = people.filter((p) => p.days.length > 1).length;
  const count = (step: string) => people.filter((p) => [...p.steps].some((s) => s === step)).length;
  const share = (n: number) => (people.length ? `${Math.round((n / people.length) * 100)}%` : '—');

  const placeOn = params.place ? held.find((h) => h.place.key === params.place)?.place : undefined;
  const narrowed: Record<(typeof NARROWING)[number], (p: BuyerRow) => boolean> = {
    step: (p) => [...p.steps].some((s) => s === params.step),
    why: (p) => p.why === params.why,
    budget: (p) => p.budget === params.budget,
    stopped: (p) => left(p, now) && lastScreen(p.rows) === params.stopped,
    place: (p) =>
      p.interests.some(
        (i) =>
          i.place.key === params.place && (i.watched >= 0.5 || i.opened > 0 || i.saved || i.shared),
      ),
    q: (p) => holds(p, params.q ?? ''),
  };
  const by = NARROWING.filter((k) => params[k]);
  const list = people
    .filter((p) => by.every((k) => narrowed[k](p)))
    .sort((a, b) =>
      params.sort === 'minutes'
        ? b.minutes - a.minutes
        : params.sort === 'films'
          ? b.half - a.half || b.films - a.films
          : b.last.localeCompare(a.last),
    );
  const byWords: Record<(typeof NARROWING)[number], string> = {
    step: STEPS.find((s) => s.key === params.step)?.words ?? '',
    why: `Said “${params.why}”`,
    budget: `Budget ${params.budget}`,
    stopped: `Came once, and stopped at ${params.stopped}`,
    place: `Held by ${placeOn?.name ?? 'a place'}`,
    q: `“${params.q}” in their name, places or searches`,
  };

  return (
    <div className="space-y-3">
      <Stretch
        days={params.days}
        team={showTeam}
        href={(over) =>
          href({ days: over.days ?? params.days, team: (over.team ?? showTeam) ? '1' : '0' })
        }
        note="A person is an account, or a phone nobody signed in on. Agents are under Agents. Eastern time."
      />
      <Tiles
        tiles={[
          { label: 'Buyers', value: people.length, sub: `used the app in ${params.days} days` },
          {
            label: 'New',
            value: people.filter((p) => p.fresh).length,
            sub: 'first seen in this stretch',
          },
          { label: 'Came back', value: back, sub: `another day · ${share(back)} of them` },
          {
            label: 'Time in the app',
            value: minutes(median(people.map((p) => p.minutes)) ?? 0),
            sub: 'all visits, the middle person',
          },
          {
            label: 'Films seen half through',
            value: people.filter((p) => p.half > 0).length,
            sub: `people with one or more · ${share(people.filter((p) => p.half > 0).length)}`,
          },
          {
            label: 'Reached out',
            value: count('asked'),
            sub: 'wrote to an agent, or asked for a place',
          },
        ]}
      />
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="How far they get" note="Each step on its own. Tap one for the people.">
          <Bars
            of={people.length}
            rows={STEPS.map((s) => ({
              label: s.words,
              n: count(s.key),
              href: only('step', s.key),
              on: params.step === s.key,
            }))}
          />
        </Card>
        <Card
          title="What they say they want"
          note="Their last answers to the feed’s questions. Most have not answered."
        >
          <div className="space-y-3">
            <Bars
              rows={tallyOf(people.map((p) => p.why)).map(([w, n]) => ({
                label: w,
                n,
                href: only('why', w),
                on: params.why === w,
              }))}
            />
            <Bars
              rows={tallyOf(people.map((p) => p.budget)).map(([w, n]) => ({
                label: w,
                n,
                href: only('budget', w),
                on: params.budget === w,
              }))}
            />
          </div>
        </Card>
        <Card
          title="Where they stopped"
          note={`The last screen of the ${gone.length} who came on one day and have been gone two days or more.`}
        >
          <Bars
            rows={tallyOf(gone.map((p) => lastScreen(p.rows)))
              .slice(0, 8)
              .map(([w, n]) => ({
                label: w,
                n,
                href: only('stopped', w),
                on: params.stopped === w,
              }))}
          />
        </Card>
      </div>
      <Card
        title="Places that held them"
        note="By people, not plays: who saw half its film or more, opened its page, or kept it. Tap one for the people."
      >
        <Table
          head={['Place', 'City', 'People', 'Half its film', 'Opened it', 'Saved or shared']}
          rows={held.slice(0, 12).map((h) => ({
            key: h.place.key,
            cells: [
              <Link
                key="n"
                href={only('place', h.place.key)}
                className={`font-medium hover:underline ${params.place === h.place.key ? 'text-green' : ''}`}
              >
                {h.place.name}
              </Link>,
              <span key="c" className="text-ink2">
                {h.place.kind === 'city'
                  ? 'City film'
                  : h.place.kind === 'home'
                    ? `Home · ${h.place.city ?? ''}`
                    : h.place.city}
              </span>,
              h.people,
              h.half || '',
              h.opened || '',
              h.kept || '',
            ],
          }))}
        />
      </Card>
      <section id="people" className="scroll-mt-16 rounded-2xl border border-line bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <h2 className="font-semibold text-[13px]">
            {list.length} {list.length === 1 ? 'person' : 'people'}
          </h2>
          {by.map((k) => (
            <Link
              key={k}
              href={`${href({ [k]: undefined })}#people`}
              className="rounded-full bg-green px-3 py-0.5 text-[13px] text-white"
            >
              {byWords[k]} ×
            </Link>
          ))}
          <span className="ml-auto flex gap-3 text-[13px]">
            {(
              [
                ['last', 'Last seen'],
                ['minutes', 'Time in the app'],
                ['films', 'Films'],
              ] as const
            ).map(([k, w]) => (
              <Link
                key={k}
                href={`${href({ sort: k })}#people`}
                className={params.sort === k ? 'font-semibold' : 'text-green underline'}
              >
                {w}
              </Link>
            ))}
          </span>
        </div>
        <Table
          empty="Nobody like that in this stretch."
          head={[
            'Person',
            'Got to',
            'Most drawn to',
            'Said',
            'Days',
            'Time',
            'Films (half+)',
            'Last seen',
          ]}
          rows={list.slice(0, SHOWN).map((p) => ({
            key: p.key,
            cells: [
              <span key="n">
                <Link
                  href={`/admin/people/buyer/${p.key}`}
                  className="font-medium text-green hover:underline"
                >
                  {called(p)}
                </Link>
                {p.team ? <span className="ml-1.5 text-muted text-xs">team</span> : null}
                {p.email && p.email !== p.name ? (
                  <span className="block text-ink2 text-xs">{p.email}</span>
                ) : null}
              </span>,
              furthest(p.steps),
              <span key="d" className="text-ink2">
                {p.interests
                  .filter((i) => i.weight >= 0.5)
                  .slice(0, 3)
                  .map((i) => i.place.name)
                  .join(', ')}
              </span>,
              <span key="s" className="text-ink2">
                {[p.why, p.budget].filter(Boolean).join(' · ')}
              </span>,
              p.days.length,
              minutes(p.minutes),
              p.films ? `${p.films} (${p.half})` : '',
              <span key="l" className="whitespace-nowrap">
                {when(p.last)}
                {p.first < p.last && day(p.first) !== day(p.last) ? (
                  <span className="block text-muted text-xs">since {day(p.first)}</span>
                ) : null}
              </span>,
            ],
          }))}
        />
        {list.length > SHOWN ? (
          <p className="mt-2 mb-0 text-ink2 text-sm">
            The first {SHOWN} of {list.length}. Narrow it above, or find somebody by name.
          </p>
        ) : null}
      </section>
    </div>
  );
}
