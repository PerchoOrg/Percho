/**
 * Is the site up, and how fast (phase1051). The database asks
 * percho.co/api/health every minute (`site_check()`); this card reads the
 * answers: now, the last 24 hours in quarter hours, and the uptime of the
 * week and the month. A minute with no check is the database down.
 */
import {
  type CheckBucket,
  formatMs,
  formatUptime,
  minutesDown,
  outages,
  typical,
  uptime,
  worst,
} from '@/lib/site-health/summary';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { SERIES_COLORS } from './chart-colors';
import { LineChart } from './charts';

const QUARTER = 15;
/** A quarter hour whose slowest feed builds pass this is drawn as slow. */
const SLOW_FEED_MS = 3000;

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export async function SiteHealth() {
  const db = createUncachedServiceClient();
  const [day, week, month, last] = await Promise.all([
    db.rpc('site_check_buckets', { p_hours: 24, p_minutes: QUARTER }),
    db.rpc('site_check_buckets', { p_hours: 24 * 7, p_minutes: 120 }),
    db.rpc('site_check_buckets', { p_hours: 24 * 30, p_minutes: 24 * 60 }),
    db
      .from('site_checks')
      .select('at, ok, feed_ms, db_ms, total_ms, error')
      .not('ok', 'is', null)
      .order('at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const quarters = ((day.data ?? []) as CheckBucket[]).filter((b) => b.expected > 0);
  const now = last.data;
  const failed = day.error ?? week.error ?? month.error ?? last.error;

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4">
      <h2 className="font-semibold text-[13px]">Site health</h2>
      <p className="mt-0.5 mb-3 text-xs">
        {failed ? (
          <span className="text-red-600">● The checks could not be read: {failed.message}</span>
        ) : !now ? (
          <span className="text-muted">No check has answered yet.</span>
        ) : (
          <span className={now.ok ? 'text-emerald-700' : 'text-red-600'}>
            ● {now.ok ? 'Up' : `Down — ${now.error ?? 'the check failed'}`} ·{' '}
            {clock.format(new Date(now.at))} ET
            {now.ok ? ` · feed built in ${formatMs(now.feed_ms)}` : ''}
          </span>
        )}
        <span className="text-muted">
          {' '}
          Checked every minute from the database: one row read, then the phone's feed built.
        </span>
      </p>

      <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <dl className="grid grid-cols-[1fr_auto] content-start gap-x-3 gap-y-1.5 text-[13px]">
          {(
            [
              ['Up, last 24 hours', formatUptime(uptime(quarters)), minutesDown(quarters)],
              [
                'Up, last 7 days',
                formatUptime(uptime((week.data ?? []) as CheckBucket[])),
                minutesDown((week.data ?? []) as CheckBucket[]),
              ],
              [
                'Up, last 30 days',
                formatUptime(uptime((month.data ?? []) as CheckBucket[])),
                minutesDown((month.data ?? []) as CheckBucket[]),
              ],
            ] as const
          ).map(([label, share, down]) => (
            <div key={label} className="contents">
              <dt>{label}</dt>
              <dd className="text-right font-semibold tabular-nums">
                {share}
                <span className="font-normal text-muted">
                  {' '}
                  · {down === 0 ? 'no minute down' : `${down} min down`}
                </span>
              </dd>
            </div>
          ))}
          {(
            [
              ['Feed build', quarters.map((b) => b.feed_p50), quarters.map((b) => b.feed_p95)],
              ['One database read', quarters.map((b) => b.db_p50), quarters.map((b) => b.db_p95)],
              [
                'Whole check, from the database',
                quarters.map((b) => b.total_p50),
                quarters.map((b) => b.total_p95),
              ],
            ] as const
          ).map(([label, mid, high]) => (
            <div key={label} className="contents">
              <dt>{label}, 24 hours</dt>
              <dd className="text-right font-semibold tabular-nums">
                {formatMs(typical(mid))}
                <span className="font-normal text-muted"> · worst {formatMs(worst(high))}</span>
              </dd>
            </div>
          ))}
        </dl>

        <div className="min-w-0 space-y-3">
          <div>
            <div
              className="flex h-6 gap-px"
              role="img"
              aria-label="Each quarter hour of the last 24"
            >
              {quarters.map((b) => {
                const down = Math.max(0, b.expected - b.up);
                const slow = (b.feed_p95 ?? 0) > SLOW_FEED_MS;
                return (
                  <span
                    key={b.bucket}
                    title={`${clock.format(new Date(b.bucket))} ET — ${
                      down > 0 ? `${down} of ${b.expected} checks failed` : 'up'
                    } · feed ${formatMs(b.feed_p50)}, slowest ${formatMs(b.feed_p95)}`}
                    className={`flex-1 rounded-sm ${
                      down > 0 ? 'bg-red-500' : slow ? 'bg-amber-400' : 'bg-emerald-500'
                    }`}
                  />
                );
              })}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted">
              <span>24 hours ago</span>
              <span>
                Green up · amber feed slower than {formatMs(SLOW_FEED_MS)} · red a check failed
              </span>
              <span>now</span>
            </div>
          </div>
          <LineChart
            title="Feed build time over the last 24 hours, in milliseconds"
            labels={quarters.map((b) => `${clock.format(new Date(b.bucket))} ET`)}
            unit=" ms"
            series={[
              {
                name: 'Typical',
                color: SERIES_COLORS[0],
                values: quarters.map((b) => b.feed_p50),
              },
              {
                name: 'Slowest 5%',
                color: SERIES_COLORS[1],
                values: quarters.map((b) => b.feed_p95),
              },
            ]}
          />
          {outages(quarters, QUARTER).length > 0 ? (
            <ul className="space-y-0.5 text-[13px]">
              {outages(quarters, QUARTER)
                .slice(0, 6)
                .map((o) => (
                  <li key={o.from}>
                    <span className="text-red-600">●</span> {clock.format(new Date(o.from))} ET —{' '}
                    {o.down} failed {o.down === 1 ? 'check' : 'checks'} within {o.minutes} minutes
                  </li>
                ))}
            </ul>
          ) : null}
        </div>
      </div>
    </section>
  );
}
