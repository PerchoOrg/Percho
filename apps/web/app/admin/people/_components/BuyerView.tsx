/**
 * One buyer, or one phone nobody signed in on (phase1264): who they are and
 * what they want in a line each, then what held them, what they typed, whom
 * they talked to, and every visit told step by step.
 */
import { STEPS, answers, cameBy, furthest, screens, searches, tallyOf } from '@/lib/usage/people';
import type { OnePerson } from '@/lib/usage/people-read';
import { questionWords } from '@/lib/usage/person-story';
import Link from 'next/link';
import { Bars, Card, Table, Tiles } from './parts';
import { DaysStrip, Lists, Threads, Visits } from './shared';
import { called, day, minutes, when } from './words';

export function BuyerView({ id, one }: { id: string; one: OnePerson }) {
  const { person, book } = one;
  const said = person ? [...answers(person.rows)] : [];
  const typed = person ? searches(person.rows) : [];
  const drawn = person?.interests.filter((i) => i.weight >= 0.25) ?? [];
  const cities = tallyOf(drawn.map((i) => i.place.city));
  const from = person ? cameBy(person.rows) : null;
  return (
    <div className="space-y-3">
      <div>
        <h1 className="m-0 font-semibold text-xl">{called({ key: id, name: one.name })}</h1>
        <p className="mt-0.5 mb-0 text-ink2 text-sm">
          {[
            one.email !== one.name ? one.email : null,
            one.joinedAt ? `signed up ${day(one.joinedAt)}` : 'never signed in',
            person ? `first seen ${day(person.first)}` : null,
            person
              ? `last seen ${when(person.last)}`
              : 'has not used the app since usage was counted',
            person && person.phones.length > 1 ? `${person.phones.length} phones` : null,
            from ? `came in by ${from}` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          {one.agentSlug ? (
            <>
              {' '}
              ·{' '}
              <Link href={`/admin/people/agent/${one.agentSlug}`} className="text-green underline">
                also an agent
              </Link>
            </>
          ) : null}
        </p>
      </div>
      {person ? (
        <>
          <Tiles
            tiles={[
              {
                label: 'Got to',
                value: furthest(person.steps),
                sub: `${person.steps.size} of ${STEPS.length} steps`,
              },
              {
                label: 'Days',
                value: person.days.length,
                sub: `${person.visitList.length} visits`,
              },
              {
                label: 'Time in the app',
                value: minutes(person.minutes),
                sub: `${minutes(person.minutes / Math.max(1, person.visitList.length))} a visit`,
              },
              {
                label: 'Films',
                value: person.films,
                sub: `${person.half} seen half through or more`,
              },
              {
                label: 'Places opened',
                value: person.interests.filter((i) => i.opened > 0).length,
                sub: `${person.interests.filter((i) => i.saved).length} saved · ${person.interests.filter((i) => i.shared).length} shared`,
              },
              {
                label: 'Searches',
                value: typed.length,
                sub: `${typed.filter((s) => s.places === 0).length} found nothing`,
              },
            ]}
          />
          <div className="grid gap-3 lg:grid-cols-3">
            <Card title="When they were here">
              <DaysStrip person={person} />
            </Card>
            <Card title="What they said" note="Their last answer to each question.">
              {said.length === 0 ? (
                <p className="m-0 text-ink2 text-sm">No question answered.</p>
              ) : (
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
                  {said.map(([q, a]) => (
                    <div key={q} className="contents">
                      <dt className="text-ink2 first-letter:uppercase">{questionWords(q)}</dt>
                      <dd className="m-0 font-medium">{a}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
            <Card title="Where they spend it" note="Times each screen came up.">
              <Bars
                rows={screens(person.rows)
                  .slice(0, 7)
                  .map(([label, n]) => ({ label, n }))}
              />
            </Card>
          </div>
          <Card
            title="What they are drawn to"
            note={
              cities.length > 0
                ? `Mostly ${cities
                    .slice(0, 4)
                    .map(([c, n]) => `${c} (${n})`)
                    .join(', ')}. Kept first, then opened, then how much of the film ran.`
                : undefined
            }
          >
            <Table
              empty="No place held them yet."
              head={['Place', 'City', 'Film', 'Page opened', '']}
              rows={drawn.slice(0, 25).map((i) => ({
                key: i.place.key,
                cells: [
                  <span key="n" className="font-medium">
                    {i.place.name}
                  </span>,
                  <span key="c" className="text-ink2">
                    {i.place.kind === 'city'
                      ? 'City film'
                      : i.place.kind === 'home'
                        ? `Home · ${i.place.city ?? ''}`
                        : i.place.city}
                  </span>,
                  i.watches > 0
                    ? `${Math.round(i.watched * 100)}%${i.watches > 1 ? ` · ${i.watches} times` : ''}`
                    : '',
                  i.opened || '',
                  <span key="k" className="font-medium text-green">
                    {[i.saved ? '♥ Saved' : '', i.shared ? 'Shared' : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>,
                ],
              }))}
            />
          </Card>
        </>
      ) : null}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Searches" note="What they typed, and how many places it found.">
          <Table
            empty="Never searched."
            head={['Typed', 'Found', 'When']}
            rows={typed.slice(0, 20).map((s) => ({
              key: s.at,
              cells: [s.q, s.places || <b key="0">nothing</b>, when(s.at)],
            }))}
          />
        </Card>
        <Card title="Asked for" note="“Request” after a search that found nothing.">
          <Table
            empty="Nothing asked for."
            head={['Place', 'When']}
            rows={one.requests.map((r) => ({
              key: r.at,
              cells: [r.name ?? `“${r.q}”`, when(r.at)],
            }))}
          />
        </Card>
        <Card title="Talking with agents" note="Who wrote and when; not what.">
          <Threads threads={one.threads} side="buyer" />
        </Card>
        <Card title="Lists agents sent them">
          <Lists lists={one.lists} side="buyer" />
        </Card>
      </div>
      {person ? (
        <Card title="Every visit" note="Newest first. Eastern time, by the phone’s clock.">
          <Visits person={person} book={book} />
        </Card>
      ) : null}
    </div>
  );
}
