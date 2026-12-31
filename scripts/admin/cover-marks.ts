/**
 * The marks of the covers on the app's map that have none (phase1597,
 * `apps/web/lib/communities/cover-mark.ts`). A new cover gets its mark as it
 * is made; this was for those already there, and is safe to run again.
 *
 *   pnpm community:marks            # how many are missing
 *   pnpm community:marks --apply    # make them
 */
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { storeMark } from '../../apps/web/lib/communities/cover-mark.js';

async function main() {
  const envPath = new URL('../../.env.local', import.meta.url);
  if (existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m?.[1] && m[2] !== undefined && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  const sb = createClient(url, key, { auth: { persistSession: false } });

  // What the map draws: the covers in the feed's own answer.
  const feed = await fetch(
    'https://www.percho.co/api/mobile/feed?stage=4&offset=0&limit=12&videosOnly=1&words=0&listings=0',
  );
  if (!feed.ok) throw new Error(`the feed answered ${feed.status}`);
  const covers = [
    ...new Set([...(await feed.text()).matchAll(/community-covers\/([^"?\\]+)/g)].map((m) => m[1])),
  ].filter((c): c is string => Boolean(c));

  const open = `${url}/storage/v1/object/public/community-covers`;
  const todo = [...covers];
  let missing = 0;
  let made = 0;
  const failed: string[] = [];
  async function work() {
    for (let cover = todo.pop(); cover; cover = todo.pop()) {
      if ((await fetch(`${open}/marks/${cover}`, { method: 'HEAD' })).ok) continue;
      missing++;
      if (!process.argv.includes('--apply')) continue;
      const photo = await fetch(`${open}/${cover}`);
      const why = photo.ok
        ? await storeMark(sb, cover, await photo.arrayBuffer())
        : `the cover answered ${photo.status}`;
      if (why) failed.push(`${cover}: ${why}`);
      else made++;
    }
  }
  await Promise.all(Array.from({ length: 8 }, work));
  console.warn(`${covers.length} covers, ${missing} without a mark, ${made} made`);
  for (const f of failed) console.error(f);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
