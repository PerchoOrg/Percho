/** The parts of a person's page that a buyer's and an agent's share (phase1264). */
import type { Person, PlaceBook } from '@/lib/usage/people';
import type { ListSeen, ThreadSeen } from '@/lib/usage/people-read';
import { story } from '@/lib/usage/person-story';
import { dayKey, shiftDay } from '@/lib/usage/summary';
import Link from 'next/link';
import { Table } from './parts';
import { clock, day, hours, minutes, when } from './words';

/** Minutes in the app each day of the last ten weeks they were around, a column a day. */
export function DaysStrip({ person }: { person: Person }) {
  const byDay = new Map<string, number>();
  for (const v of person.visitList) {
    const d = dayKey(v.start);
    byDay.set(d, (byDay.get(d) ?? 0) + Math.max(v.minutes, 0.5));
  }
  const today = dayKey(new Date());
  const from = [dayKey(person.first), shiftDay(today, -69)].sort()[1] ?? today;
  const all: string[] = [];
  for (let d = from; d <= today; d = shiftDay(d, 1)) all.push(d);
  const top = Math.max(1, ...byDay.values());
  return (
    <div>
      <div className="flex h-20 items-end gap-0.5">
        {all.map((d) => {
          const m = byDay.get(d) ?? 0;
          return (
            <span
              key={d}
              title={`${day(`${d}T17:00:00Z`)}: ${m ? minutes(m) : 'not there'}`}
              className={`block min-w-[3px] max-w-6 flex-1 rounded-t ${m ? 'bg-green' : 'bg-line'}`}
              style={{ height: m ? `${Math.max(8, (m / top) * 100)}%` : '2px' }}
            />
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-muted text-xs">
        <span>{day(`${from}T17:00:00Z`)}</span>
        <span>most in a day: {minutes(top)}</span>
        <span>today</span>
      </div>
    </div>
  );
}

/** Every visit, the newest first, each told line by line; the first few open. */
export function Visits({ person, book }: { person: Person; book: PlaceBook }) {
  const SHOWN = 60;
  return (
    <div className="space-y-1.5">
      {person.visitList.slice(0, SHOWN).map((v, i) => {
        const lines = story(v.rows, book);
        return (
          <details key={v.start} open={i < 3} className="rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer text-sm">
              <span className="font-medium">{when(v.start)}</span>
              <span className="text-ink2">
                {' '}
                · {minutes(v.minutes)} · {lines.length} {lines.length === 1 ? 'thing' : 'things'}
              </span>
            </summary>
            <ol className="mt-1.5 mb-0 max-h-80 list-none space-y-0.5 overflow-y-auto p-0 text-[13px]">
              {lines.map((l) => (
                <li key={`${l.at}|${l.text}`} className="flex gap-3">
                  <span className="w-16 shrink-0 text-muted tabular-nums">{clock(l.at)}</span>
                  <span>{l.text}</span>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
      {person.visitList.length > SHOWN ? (
        <p className="m-0 text-ink2 text-sm">
          The last {SHOWN} of {person.visitList.length} visits.
        </p>
      ) : null}
    </div>
  );
}

/** Community Picks lists: from an agent's side the client, from a client's the agent. */
export function Lists({ lists, side }: { lists: ListSeen[]; side: 'agent' | 'buyer' }) {
  return (
    <Table
      empty="No lists."
      head={[
        side === 'agent' ? 'Client' : 'From',
        'Places',
        'Sent',
        'Opened',
        '♥',
        'Maybe',
        '✕',
        '',
      ]}
      rows={lists.map((l) => ({
        key: l.id,
        id: `list-${l.id}`,
        cells: [
          side === 'agent' ? (
            <span key="n" className="font-medium">
              {l.client}
            </span>
          ) : (
            <Link
              key="n"
              href={`/admin/people/agent/${l.agentSlug ?? ''}`}
              className="font-medium text-green hover:underline"
            >
              {l.agent}
            </Link>
          ),
          l.communities,
          l.draft ? 'Draft' : day(l.sentAt),
          l.openedAt ? day(l.openedAt) : '—',
          l.liked || '',
          l.maybe || '',
          l.passed || '',
          l.brief ? (
            <Link
              key="p"
              href={`/admin/people/pages#list-${l.id}`}
              className="text-green underline"
            >
              What they did
            </Link>
          ) : (
            <a
              key="p"
              href={`/p/${l.code}?preview=1`}
              target="_blank"
              rel="noreferrer"
              className="text-green underline"
            >
              The list ↗
            </a>
          ),
        ],
      }))}
    />
  );
}

/** Conversations by who wrote and when. What was written stays between the two. */
export function Threads({ threads, side }: { threads: ThreadSeen[]; side: 'agent' | 'buyer' }) {
  return (
    <Table
      empty="No messages."
      head={[
        side === 'agent' ? 'Client' : 'Agent',
        'From the buyer',
        'From the agent',
        'Reply takes',
        'Last',
        '',
      ]}
      rows={threads.map((t) => ({
        key: t.id,
        cells: [
          t.href ? (
            <Link key="w" href={t.href} className="font-medium text-green hover:underline">
              {t.who}
            </Link>
          ) : (
            t.who
          ),
          t.fromBuyer,
          t.fromAgent,
          hours(t.replyHours),
          t.last ? when(t.last) : '—',
          t.waiting ? (
            <span key="x" className="font-semibold text-amber-700">
              Waiting on the agent
            </span>
          ) : (
            ''
          ),
        ],
      }))}
    />
  );
}
