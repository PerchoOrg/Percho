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

/** What the phone files a picture's wait under (`pictureKind` in the app), in words. */
const PICTURES: Record<string, string> = {
  mark: 'a mark on the map',
  'photo/cover': 'a card in Search',
  'photo/coverWide': 'a small cover',
  'photo/coverThird': 'one under "You may also like"',
  'photo/square': "a page's small photo",
  'photo/full': "a page's large photo",
  original: 'a file as it was stored',
};

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export async function SiteHealth() {
  const db = createUncachedServiceClient();
  const [day, week, month, routes, hours, phone, last] = await Promise.all([
    db.rpc('site_check_buckets', { p_hours: 24, p_minutes: QUARTER }),
    db.rpc('site_check_buckets', { p_hours: 24 * 7, p_minutes: 120 }),
    db.rpc('site_check_buckets', { p_hours: 24 * 30, p_minutes: 24 * 60 }),
    db.rpc('request_timing_routes', { p_hours: 24 }),
    db.rpc('request_timing_buckets', { p_hours: 24, p_minutes: 60 }),
    db.rpc('phone_timings', { p_hours: 24 }),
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
  const asked = routes.data ?? [];
  const hourly = hours.data ?? [];
  const requests = asked.reduce((n, r) => n + r.requests, 0);
  const waits = phone.data ?? [];
  const wait = (what: string) => waits.find((w) => w.what === what);
  const phoneRequests = waits.filter((w) => w.what === 'request');
  // A picture's wait is filed under what its address says it is (phase1601).
  const pictures = waits
    .filter((w) => w.what === 'picture')
    .map((w) => [`Picture asked → drawn: ${PICTURES[w.route] ?? w.route}`, w] as const);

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

      <h3 className="mt-5 font-semibold text-[13px]">Requests from the app, last 24 hours</h3>
      <p className="mt-0.5 mb-3 text-muted text-xs">
        Every request the app made, timed on the server from arrival to answer — the trip to the
        phone is not in it. Typical is the middle request; slow is the one 19 in 20 beat.
      </p>
      {routes.error || hours.error ? (
        <p className="text-red-600 text-xs">
          ● The timings could not be read: {(routes.error ?? hours.error)?.message}
        </p>
      ) : requests === 0 ? (
        <p className="text-muted text-xs">No request has been timed yet.</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
          <LineChart
            title="Request time each hour of the last 24, in milliseconds"
            labels={hourly.map((b) => `${clock.format(new Date(b.bucket))} ET`)}
            unit=" ms"
            series={[
              { name: 'Typical', color: SERIES_COLORS[0], values: hourly.map((b) => b.p50) },
              { name: 'Slow', color: SERIES_COLORS[1], values: hourly.map((b) => b.p95) },
            ]}
          />
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-muted text-xs">
                <tr>
                  <th className="pb-1 font-normal">Request</th>
                  <th className="pb-1 text-right font-normal">Count</th>
                  <th className="pb-1 text-right font-normal">Typical</th>
                  <th className="pb-1 text-right font-normal">Slow</th>
                  <th className="pb-1 text-right font-normal">Slowest</th>
                  <th className="pb-1 text-right font-normal">Failed</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {asked.map((r) => (
                  <tr key={`${r.method} ${r.route}`} className="border-line border-t">
                    <td className="py-1 pr-2">
                      {r.method === 'GET' ? '' : `${r.method} `}
                      {r.route.replace('/api/mobile/', '')}
                    </td>
                    <td className="text-right">{r.requests}</td>
                    <td className="text-right">{formatMs(r.p50)}</td>
                    <td className={`text-right ${r.p95 > SLOW_FEED_MS ? 'text-amber-600' : ''}`}>
                      {formatMs(r.p95)}
                    </td>
                    <td className="text-right">{formatMs(r.slowest)}</td>
                    <td className={`text-right ${r.failed > 0 ? 'text-red-600' : 'text-muted'}`}>
                      {r.failed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <h3 className="mt-5 font-semibold text-[13px]">What people waited for, last 24 hours</h3>
      <p className="mt-0.5 mb-3 text-muted text-xs">
        Timed on the phones themselves, network and all. A request runs from asked to fully
        received; one with no answer at all counts as failed.
      </p>
      {phone.error ? (
        <p className="text-red-600 text-xs">
          ● The phones' timings could not be read: {phone.error.message}
        </p>
      ) : waits.length === 0 ? (
        <p className="text-muted text-xs">
          No phone has reported yet — it starts with the app update that carries the timing.
        </p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
          <dl className="grid grid-cols-[1fr_auto] content-start gap-x-3 gap-y-1.5 text-[13px]">
            {(
              [
                ['App opened → first card', wait('feed_ready')],
                ['Card in front → film moving', wait('film_start')],
                ...pictures,
              ] as const
            ).map(([label, w]) => (
              <div key={label} className="contents">
                <dt>
                  {label}
                  <span className="text-muted"> · {w?.waits ?? 0} times</span>
                </dt>
                <dd className="text-right font-semibold tabular-nums">
                  {formatMs(w?.p50 ?? null)}
                  <span className="font-normal text-muted"> · slow {formatMs(w?.p95 ?? null)}</span>
                </dd>
              </div>
            ))}
            <div className="contents">
              <dt>Phones reporting</dt>
              <dd className="text-right font-semibold tabular-nums">
                {Math.max(0, ...waits.map((w) => w.phones))}
              </dd>
            </div>
          </dl>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-[13px]">
              <thead className="text-left text-muted text-xs">
                <tr>
                  <th className="pb-1 font-normal">Request, on the phone</th>
                  <th className="pb-1 text-right font-normal">Count</th>
                  <th className="pb-1 text-right font-normal">Typical</th>
                  <th className="pb-1 text-right font-normal">Slow</th>
                  <th className="pb-1 text-right font-normal">Slowest</th>
                  <th className="pb-1 text-right font-normal">Failed</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {phoneRequests.map((r) => (
                  <tr key={r.route} className="border-line border-t">
                    <td className="py-1 pr-2">{r.route.replace('/api/mobile/', '')}</td>
                    <td className="text-right">{r.waits}</td>
                    <td className="text-right">{formatMs(r.p50)}</td>
                    <td className={`text-right ${r.p95 > SLOW_FEED_MS ? 'text-amber-600' : ''}`}>
                      {formatMs(r.p95)}
                    </td>
                    <td className="text-right">{formatMs(r.slowest)}</td>
                    <td className={`text-right ${r.failed > 0 ? 'text-red-600' : 'text-muted'}`}>
                      {r.failed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
