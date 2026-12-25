/** What the people pages are drawn with (phase1264), in the Dashboard's look. */
import Link from 'next/link';

export function Card({
  title,
  note,
  children,
  id,
}: { title: string; note?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="min-w-0 scroll-mt-16 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-semibold text-[13px]">{title}</h2>
      {note ? <p className="mt-0.5 mb-3 text-muted text-xs">{note}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

export function Tiles({
  tiles,
}: { tiles: { label: string; value: React.ReactNode; sub: string }[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {tiles.map((t) => (
        <div key={t.label} className="min-w-0 rounded-2xl border border-line bg-surface p-4">
          <div className="text-ink2 text-xs">{t.label}</div>
          <div className="mt-1 font-semibold text-2xl tabular-nums leading-tight tracking-tight">
            {t.value}
          </div>
          <div className="mt-0.5 text-muted text-xs">{t.sub}</div>
        </div>
      ))}
    </div>
  );
}

const BAR =
  'grid grid-cols-[minmax(0,1.5fr)_1fr_2rem] items-center gap-2.5 rounded-md px-1.5 py-1 text-[13px]';

function Bar({ label, n, top }: { label: string; n: number; top: number }) {
  return (
    <>
      <span>{label}</span>
      <span className="h-3 overflow-hidden rounded bg-bg">
        <span className="block h-full rounded bg-green" style={{ width: `${(n / top) * 100}%` }} />
      </span>
      <span className="text-right font-semibold tabular-nums">{n}</span>
    </>
  );
}

/** Counts as bars; a row with an address opens the people behind it. */
export function Bars({
  rows,
  of,
}: {
  rows: { label: string; n: number; href?: string; on?: boolean }[];
  /** What a full bar is; the longest row when left out. */
  of?: number;
}) {
  const top = Math.max(1, of ?? Math.max(0, ...rows.map((r) => r.n)));
  if (rows.length === 0) return <p className="m-0 text-ink2 text-sm">Nothing yet.</p>;
  return (
    <div className="space-y-0.5">
      {rows.map((r) =>
        r.href ? (
          <Link
            key={r.label}
            href={r.href}
            className={`${BAR} hover:bg-bg ${r.on ? 'bg-green/10' : ''}`}
          >
            <Bar label={r.label} n={r.n} top={top} />
          </Link>
        ) : (
          <div key={r.label} className={BAR}>
            <Bar label={r.label} n={r.n} top={top} />
          </div>
        ),
      )}
    </div>
  );
}

export function Table({
  head,
  rows,
  empty = 'Nothing yet.',
}: {
  head: string[];
  rows: { key: string; id?: string; cells: React.ReactNode[] }[];
  empty?: string;
}) {
  if (rows.length === 0) return <p className="m-0 text-ink2 text-sm">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-line border-b text-ink2 text-xs">
            {head.map((h) => (
              <th key={h} className="whitespace-nowrap px-2 py-1.5 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.key}
              id={r.id}
              className="scroll-mt-16 border-line/60 border-b align-top last:border-0 target:bg-green/10"
            >
              {r.cells.map((c, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: a cell's position is its identity
                <td key={i} className="px-2 py-1.5 tabular-nums">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DAYS = [7, 30, 90];

/** The stretch being looked at, and whether our own phones are in it. */
export function Stretch({
  days,
  team,
  href,
  note,
}: {
  days: number;
  team: boolean;
  href: (over: { days?: number; team?: boolean }) => string;
  note: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {DAYS.map((n) => (
        <Link
          key={n}
          href={href({ days: n })}
          className={`rounded-full border px-3 py-1 ${
            n === days ? 'border-green bg-green text-white' : 'border-line bg-surface text-ink2'
          }`}
        >
          {n} days
        </Link>
      ))}
      <span className="text-muted">{note}</span>
      <Link href={href({ team: !team })} className="ml-auto text-green underline">
        {team ? 'Leave the team out' : 'Show the team too'}
      </Link>
    </div>
  );
}
