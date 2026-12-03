/**
 * Give the Mac mini watcher what it needs to send an email (phase605).
 *
 * `host_watch()` runs in the database and mails through Resend when the Mac
 * goes quiet or one of its agents is down. It reads three entries from
 * Supabase Vault; this writes them — the Resend key and sender from
 * `.env.local`, the recipient from the command line. Nothing is printed but
 * the names. Run again to change any of them.
 *
 * Usage, from apps/web:
 *   pnpm tsx ../../scripts/admin/set-host-alert-secrets.ts --to <address>
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

async function main() {
  const argv = process.argv.slice(2);
  const to = argv.includes('--to') ? argv[argv.indexOf('--to') + 1] : undefined;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resend = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!url || !key || !resend || !from) {
    throw new Error(
      'needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY and RESEND_FROM_EMAIL in .env.local',
    );
  }
  if (!to || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) throw new Error('--to <address> is required');

  const sb = createClient(url, key);
  const secrets = {
    resend_api_key: resend,
    host_alert_from: `Percho <${from}>`,
    host_alert_to: to,
  };
  for (const [secret_name, secret_value] of Object.entries(secrets)) {
    const { error } = await sb.rpc('host_alert_secret_set', { secret_name, secret_value });
    if (error) throw new Error(`${secret_name}: ${error.message}`);
    console.log(`set ${secret_name}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
