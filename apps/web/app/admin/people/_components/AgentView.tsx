/**
 * One agent (phase1264): what they sent and what came of it, their clients
 * and how fast they write back, which of the agent's tools they use, and
 * every visit told step by step.
 */
import { screens } from '@/lib/usage/people';
import type { OneAgent } from '@/lib/usage/people-read';
import Link from 'next/link';
import { Bars, Card, Table, Tiles } from './parts';
import { DaysStrip, Lists, Threads, Visits } from './shared';
import { day, hours, minutes, when } from './words';

export function AgentView({ one }: { one: OneAgent }) {
  const { agent, steps, person, book } = one;
  const used = person ? screens(person.rows) : [];
  return (
    <div className="space-y-3">
      <div>
        <h1 className="m-0 font-semibold text-xl">
          {agent.name}
          {steps.team ? <span className="ml-2 font-normal text-muted text-sm">team</span> : null}
        </h1>
        <p className="mt-0.5 mb-0 text-ink2 text-sm">
          {[
            agent.brokerage,
            agent.email,
            agent.phone,
            agent.license_no ? `license ${agent.license_no}` : null,
            `signed up ${day(agent.created_at)}`,
            steps.lastSeen ? `last seen ${when(steps.lastSeen)}` : 'never signed in on the app',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <Tiles
        tiles={[
          {
            label: 'Lists sent',
            value: steps.picksSent,
            sub: `${steps.picksOpened} opened · ${steps.picksAnswered} answered`,
          },
          {
            label: 'Films sent',
            value: steps.shares,
            sub: `seen on the web ${steps.linkViews} times · ${steps.storeTaps} on to the App Store`,
          },
          { label: 'Clients', value: steps.clients, sub: 'conversations and names on lists' },
          {
            label: 'Reply takes',
            value: hours(steps.replyHours),
            sub: `${steps.fromClients} messages in, ${steps.toClients} out`,
          },
          {
            label: 'Homes looked up',
            value: steps.lookups,
            sub: `${one.lookups.filter((l) => !l.filmed).length} with no film to send`,
          },
          {
            label: 'Time in the app',
            value: person ? minutes(person.minutes) : '—',
            sub: person ? `${person.days.length} days, ${person.visitList.length} visits` : 'none',
          },
        ]}
      />
      {person ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="When they were here">
            <DaysStrip person={person} />
          </Card>
          <Card title="What they use" note="Times each screen came up.">
            <Bars rows={used.slice(0, 8).map(([label, n]) => ({ label, n }))} />
          </Card>
        </div>
      ) : null}
      <Card title="Lists they made" note="An opened list may be their own tap on the link.">
        <Lists lists={one.lists} side="agent" />
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card title="Clients they write with" note="Who wrote and when; not what.">
          <Threads threads={one.threads} side="agent" />
        </Card>
        <Card title="Homes they looked up">
          <Table
            empty="None."
            head={['Home', 'Community', '', 'When']}
            rows={one.lookups.map((l) => ({
              key: l.at,
              cells: [l.q, l.community ?? '—', l.filmed ? 'has a film' : '', day(l.at)],
            }))}
          />
        </Card>
        <Card title="Spotlights">
          <Table
            empty="None."
            head={['Community', 'Where it stands', 'When']}
            rows={one.spotlights.map((s) => ({
              key: `${s.community}|${s.at}`,
              cells: [s.community, s.status, day(s.at)],
            }))}
          />
        </Card>
        <Card title="Films and places they looked at">
          <Table
            empty="None."
            head={['Place', 'City', 'Opened', '']}
            rows={(person?.interests ?? [])
              .filter((i) => i.weight >= 0.5)
              .slice(0, 15)
              .map((i) => ({
                key: i.place.key,
                cells: [
                  i.place.name,
                  i.place.city ?? '',
                  i.opened || '',
                  [i.saved ? 'Saved' : '', i.shared ? 'Shared' : ''].filter(Boolean).join(' · '),
                ],
              }))}
          />
        </Card>
      </div>
      {person ? (
        <Card title="Every visit" note="Newest first. Eastern time, by the phone’s clock.">
          <Visits person={person} book={book} />
        </Card>
      ) : null}
      <p className="m-0 text-ink2 text-sm">
        <Link href={`/admin/people/buyer/${agent.user_id}`} className="text-green underline">
          The same person as a buyer
        </Link>
        : what they saved, searched and answered.
      </p>
    </div>
  );
}
