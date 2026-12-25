/**
 * The agents together (phase1264): how far they get — from signing up to a
 * client who answers or goes on to the app — and what each has done, a row
 * each that opens on their own page.
 */
import type { AgentSeen } from '@/lib/usage/people-read';
import { dayKey } from '@/lib/usage/summary';
import Link from 'next/link';
import { z } from 'zod';
import { Bars, Card, Stretch, Table, Tiles } from './parts';
import { day, hours } from './words';

export const agentsParams = z.object({
  days: z.coerce.number().int().min(1).max(90).catch(30),
  team: z.enum(['0', '1']).catch('0'),
});

/** Sent a client something: a film, a list, a Spotlight of their own, a message. */
const sent = (a: AgentSeen) => a.shares + a.picksSent + a.spotlightsLive + a.toClients > 0;
/** And it was opened: the list, the film on the web, or an answer written back. */
const opened = (a: AgentSeen) => a.picksOpened + a.linkViews + a.storeTaps + a.fromClients > 0;
const answered = (a: AgentSeen) => a.picksAnswered + a.fromClients + a.storeTaps > 0;

export function AgentsOverview({
  agents: all,
  params,
}: { agents: AgentSeen[]; params: z.infer<typeof agentsParams> }) {
  const team = params.team === '1';
  const agents = all
    .filter((a) => team || !a.team)
    .sort((a, b) => (b.lastSeen ?? '').localeCompare(a.lastSeen ?? ''));
  const here = agents.filter((a) => a.seenAt.length > 0);
  const sum = (f: (a: AgentSeen) => number) => agents.reduce((n, a) => n + f(a), 0);
  const href = (over: { days?: number; team?: boolean }) => {
    const q = new URLSearchParams();
    const days = over.days ?? params.days;
    if (days !== 30) q.set('days', String(days));
    if (over.team ?? team) q.set('team', '1');
    const qs = q.toString();
    return `/admin/people/agents${qs ? `?${qs}` : ''}`;
  };
  return (
    <div className="space-y-3">
      <Stretch
        days={params.days}
        team={team}
        href={href}
        note="The stretch counts who used the app; what they sent is of all time."
      />
      <Tiles
        tiles={[
          { label: 'Agents', value: agents.length, sub: 'signed up' },
          {
            label: 'Used the app',
            value: here.length,
            sub: `signed in, in the last ${params.days} days`,
          },
          {
            label: 'Lists sent',
            value: sum((a) => a.picksSent),
            sub: `${sum((a) => a.picksOpened)} opened · ${sum((a) => a.picksAnswered)} answered`,
          },
          {
            label: 'Films sent',
            value: sum((a) => a.shares),
            sub: `seen on the web ${sum((a) => a.linkViews)} times`,
          },
          {
            label: 'Messages',
            value: sum((a) => a.toClients + a.fromClients),
            sub: `${sum((a) => a.fromClients)} from clients`,
          },
          {
            label: 'On to the App Store',
            value: sum((a) => a.storeTaps),
            sub: 'taps from what they shared',
          },
        ]}
      />
      <div className="grid gap-3 lg:grid-cols-[1fr_2fr]">
        <Card title="How far they get" note="A later step counts for the ones before it.">
          <Bars
            of={agents.length}
            rows={[
              { label: 'Signed up', n: agents.length },
              { label: 'Used the app since', n: agents.filter((a) => a.lastSeen).length },
              {
                label: 'Sent something to a client',
                n: agents.filter((a) => sent(a) || opened(a)).length,
              },
              { label: 'It was opened', n: agents.filter(opened).length },
              { label: 'The client answered, or got the app', n: agents.filter(answered).length },
            ]}
          />
        </Card>
        <Card
          title="Signed up and sent nothing yet"
          note="Who to write to first: the ones who have been back."
        >
          <Table
            empty="Everybody has sent something."
            head={['Agent', 'Signed up', 'Last seen']}
            rows={agents
              .filter((a) => !sent(a) && !opened(a))
              .map((a) => ({
                key: a.slug,
                cells: [
                  <Link
                    key="n"
                    href={`/admin/people/agent/${a.slug}`}
                    className="font-medium text-green hover:underline"
                  >
                    {a.name}
                  </Link>,
                  day(a.signedUp),
                  a.lastSeen ? day(a.lastSeen) : 'never signed in on the app',
                ],
              }))}
          />
        </Card>
      </div>
      <Card
        title="Agent by agent"
        note="The last seen first. An opened list may be the agent’s own tap on the link."
      >
        <Table
          head={[
            'Agent',
            'Last seen',
            `Days in ${params.days}`,
            'Clients',
            'Lists sent',
            'Opened',
            'Answered',
            'Films sent',
            'Seen on the web',
            'Messages',
            'Reply takes',
            'Homes looked up',
            'Spotlights',
          ]}
          rows={agents.map((a) => ({
            key: a.slug,
            cells: [
              <span key="n">
                <Link
                  href={`/admin/people/agent/${a.slug}`}
                  className="font-medium text-green hover:underline"
                >
                  {a.name}
                </Link>
                {a.team ? <span className="ml-1.5 text-muted text-xs">team</span> : null}
                {a.brokerage ? (
                  <span className="block text-ink2 text-xs">{a.brokerage}</span>
                ) : null}
              </span>,
              a.lastSeen ? day(a.lastSeen) : '—',
              new Set(a.seenAt.map((at) => dayKey(at))).size || '',
              a.clients || '',
              a.picksSent || '',
              a.picksOpened || '',
              a.picksAnswered || '',
              a.shares || '',
              a.linkViews || '',
              a.toClients + a.fromClients || '',
              a.replyHours === null ? '' : hours(a.replyHours),
              a.lookups || '',
              a.spotlightsLive || '',
            ],
          }))}
        />
      </Card>
    </div>
  );
}
