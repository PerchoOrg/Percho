/**
 * What broke on phones in the last two weeks (phase1614), under Site health:
 * the pages that would not draw and the errors that closed the app, by fault.
 * The app has sent them since the build after 1.3.0; a crash in native code is
 * in App Store Connect, not here.
 */
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { appErrorRows } from '@/lib/usage/app-errors';

const DAYS = 14;
const READ = 500;
const SHOWN = 10;

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

export async function AppErrors() {
  const { data, error } = await createUncachedServiceClient()
    .from('mobile_events')
    .select('person_id, at, payload')
    .eq('type', 'app_error')
    .gte('received_at', new Date(Date.now() - DAYS * 86_400_000).toISOString())
    .order('received_at', { ascending: false })
    .limit(READ);
  const rows = appErrorRows(data ?? []);

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-[13px]">
      <h2 className="font-semibold">App errors, last {DAYS} days</h2>
      {error ? (
        <p className="mt-0.5 text-red-600 text-xs">Could not be read: {error.message}</p>
      ) : rows.length === 0 ? (
        <p className="mt-0.5 text-muted text-xs">
          None sent. Builds after 1.3.0 send them; a crash in native code is in App Store Connect.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {rows.slice(0, SHOWN).map((r) => (
            <li key={r.what} className="py-2">
              <details>
                <summary className="cursor-pointer">
                  <span className="break-words font-medium">{r.what}</span>
                  <span className="text-muted text-xs">
                    {' '}
                    {r.phones} {r.phones === 1 ? 'phone' : 'phones'} · {r.times}{' '}
                    {r.times === 1 ? 'time' : 'times'}
                    {r.fatal > 0 ? ` · closed the app ${r.fatal}` : ''}
                    {r.screens.length > 0 ? ` · ${r.screens.join(', ')}` : ''}
                    {r.versions.length > 0 ? ` · ${r.versions.join(', ')}` : ''} · last{' '}
                    {clock.format(new Date(r.lastAt))} ET
                  </span>
                </summary>
                {r.stack ? (
                  <pre className="mt-2 max-h-60 overflow-auto rounded-lg bg-bg p-2 text-[11px]">
                    {r.stack}
                  </pre>
                ) : null}
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
