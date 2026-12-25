/**
 * The owner's review of photos, ten communities a page (phase1261).
 *
 * Owner 2026-12-25: 「以后都用这种方式 我只review 照片 每次review10个社区的照片在
 * 一个页面里」, and of what follows: 「然后好了就自动渲染上线」. He was passing
 * boards one at a time; he looks at pictures instead, and the boards are passed
 * or sent back for him by what he marks (`lib/review/photo-page.ts`).
 *
 *   pnpm photo:review page [slug…]
 *       the next ten communities whose waiting board shows a picture he has
 *       not seen, the oldest board first (the named ones before any other): writes apps/web/public/demos/photo-review-NNN/index.html and
 *       keys.json. Commit and push them; he reviews at
 *       https://www.percho.co/demos/photo-review-NNN. A board with nothing new
 *       to show him — a send-back that only took a picture out — is passed
 *       then and there. Boards on a page he has not answered are left alone.
 *   pnpm photo:review apply "<the line he sends back>"
 *       every board of that page with no mark is passed as him — rendered and
 *       put on show by the Mac, as a Pass on /review; a board with marks is
 *       sent back as /review sends it: the photo out everywhere (不行) or out
 *       of this community's film (不在这部), the Mac re-plans keeping every
 *       other shot, and the new board's new pictures come on a later page.
 *       A board that changed since the page was made is skipped and said so.
 *
 * What he has seen of a community: the film on show, and every earlier board
 * of it that a reviewer passed or marked.
 *
 * `--as <email>` names the reviewer (default: the owner). Passing publishes:
 * `apply` is run on his line and nothing else.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { OFF_AIR_AT } from '../../apps/web/lib/poi/tour-steps/assemble';
import { holdBoard, passBoard, sendBack } from '../../apps/web/lib/review/boards';
import {
  PAGE_FILMS,
  type PageFilm,
  type PhotoPage,
  marksOf,
  pageHtml,
  readLine,
  unseenShots,
} from '../../apps/web/lib/review/photo-page';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');
const sb = createClient(URL, KEY);
const DEMOS = resolve(__dirname, '../../apps/web/public/demos');
const argv = process.argv.slice(2);
const asAt = argv.indexOf('--as');
const REVIEWER = asAt >= 0 ? (argv[asAt + 1] as string) : 'royxue812@gmail.com';

interface Board {
  id: string;
  run_id: string;
  community_id: string;
  version: number;
  state: string;
  photo_ids: string[];
  passed_at: string | null;
  created_at: string;
}

async function reviewer() {
  const { data } = await sb
    .from('agents')
    .select('id, user_id')
    .eq('email', REVIEWER)
    .maybeSingle();
  if (!data?.user_id) throw new Error(`no reviewer ${REVIEWER}`);
  return { me: data.id as string, userId: data.user_id as string };
}

const pagesMade = (): string[] =>
  existsSync(DEMOS)
    ? readdirSync(DEMOS)
        .filter((name) => /^photo-review-\d+$/.test(name))
        .sort()
    : [];
const readPage = (name: string): PhotoPage =>
  JSON.parse(readFileSync(join(DEMOS, name, 'keys.json'), 'utf8')) as PhotoPage;

/** What he has seen of a community: its film on show, and each earlier board a reviewer passed or marked. */
async function seenOf(communityId: string, board: Board) {
  const seen = new Set<string>();
  const { data: film } = await sb
    .from('tour_assemblies')
    .select('ordered_clips')
    .eq('community_id', communityId)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .neq('created_at', OFF_AIR_AT)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const clips = (film?.ordered_clips ?? []) as Array<{ photo_id?: string }>;
  for (const c of clips) if (c.photo_id) seen.add(c.photo_id);
  const { data: earlier } = await sb
    .from('film_boards')
    .select('id, photo_ids, passed_at')
    .eq('community_id', communityId)
    .lt('version', board.version);
  const ids = (earlier ?? []).map((b) => b.id as string);
  const { data: marked } = ids.length
    ? await sb.from('film_board_marks').select('board_id').in('board_id', ids)
    : { data: [] };
  const looked = new Set((marked ?? []).map((m) => m.board_id as string));
  for (const b of earlier ?? []) {
    if (b.passed_at || looked.has(b.id as string))
      for (const id of b.photo_ids as string[]) seen.add(id);
  }
  return { seen, was: film ? clips.length : null };
}

async function makePage() {
  const who = await reviewer();
  // Boards on a page he has not answered: still waiting, and as that page shows them.
  const pending = new Map<string, string>();
  for (const name of pagesMade())
    for (const film of readPage(name).films) pending.set(film.board, film.photoIds.join());
  const { data: waiting, error } = await sb
    .from('film_boards')
    .select('id, run_id, community_id, version, state, photo_ids, passed_at, created_at')
    .eq('state', 'review')
    .eq('kind', 'community')
    .order('created_at');
  if (error) throw new Error(error.message);
  const first = new Set(
    argv.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--as'),
  );
  const named: Board[] = [];
  if (first.size) {
    const { data: places } = await sb
      .from('communities')
      .select('id')
      .in('slug', [...first]);
    const ids = new Set((places ?? []).map((c) => c.id as string));
    named.push(...((waiting ?? []) as Board[]).filter((b) => ids.has(b.community_id)));
  }
  const queue = [...named, ...((waiting ?? []) as Board[]).filter((b) => !named.includes(b))];
  const films: PageFilm[] = [];
  for (const b of queue) {
    if (films.length >= PAGE_FILMS) break;
    if (pending.get(b.id) === b.photo_ids.join()) continue;
    const [{ data: community }, { data: run }, { seen, was }] = await Promise.all([
      sb.from('communities').select('slug, name, city').eq('id', b.community_id).single(),
      sb.from('community_tour_runs').select('step_results').eq('id', b.run_id).single(),
      seenOf(b.community_id, b),
    ]);
    if (!community || !run) continue;
    const plan = (
      run.step_results as {
        photos?: {
          shots?: Array<{ photo_id: string; label?: string | null; poi_name?: string | null }>;
          narration?: { segments?: Array<{ startClip: number; endClip: number; text: string }> };
        };
      } | null
    )?.photos;
    const shots = plan?.shots ?? [];
    if (shots.map((s) => s.photo_id).join() !== b.photo_ids.join()) {
      console.log(`skip ${community.slug} — its plan is no longer its board's`);
      continue;
    }
    const unseen = unseenShots(b.photo_ids, seen);
    if (unseen.length === 0) {
      await passBoard(sb as never, b.id, who.me, who.userId);
      console.log(`pass ${community.slug} — nothing he has not seen (board v${b.version})`);
      continue;
    }
    const { data: photos } = await sb
      .from('poi_photos')
      .select('id, storage_path, enhanced_path')
      .in(
        'id',
        unseen.map((n) => b.photo_ids[n - 1] as string),
      );
    const path = new Map(
      (photos ?? []).map((p) => [p.id as string, (p.enhanced_path ?? p.storage_path) as string]),
    );
    films.push({
      slug: community.slug,
      name: community.name,
      city: community.city ?? '',
      board: b.id,
      photoIds: b.photo_ids,
      was,
      shown: unseen.map((position) => {
        const shot = shots[position - 1];
        const photoId = b.photo_ids[position - 1] as string;
        return {
          position,
          photoId,
          label: shot?.label ?? shot?.poi_name ?? '',
          line:
            plan?.narration?.segments?.find(
              (g) => g.startClip <= position - 1 && position - 1 <= g.endClip,
            )?.text ?? '',
          url: `${URL}/storage/v1/object/public/listing-photos/${path.get(photoId) ?? ''}`,
        };
      }),
    });
  }
  if (films.length === 0) {
    console.log('no board is waiting with a picture he has not seen');
    return;
  }
  const last = pagesMade().at(-1);
  const name = `photo-review-${String(last ? Number(last.split('-').at(-1)) + 1 : 1).padStart(3, '0')}`;
  const page: PhotoPage = { name, films };
  mkdirSync(join(DEMOS, name), { recursive: true });
  writeFileSync(join(DEMOS, name, 'index.html'), pageHtml(page));
  writeFileSync(join(DEMOS, name, 'keys.json'), `${JSON.stringify(page, null, 1)}\n`);
  console.log(
    `${name}: ${films.length} communities, ${films.reduce((n, f) => n + f.shown.length, 0)} pictures — ${films.map((f) => `${f.slug} ${f.shown.length}`).join(', ')}`,
  );
  console.log(
    `commit apps/web/public/demos/${name}/ and push; then https://www.percho.co/demos/${name}`,
  );
}

async function apply(line: string) {
  const answer = readLine(line);
  if (!answer) throw new Error('that is not a line from a photo page');
  const page = readPage(answer.page);
  const { films, unknown } = marksOf(page, answer);
  if (unknown.length)
    throw new Error(`not on ${answer.page}: ${unknown.join(', ')} — nothing done`);
  const who = await reviewer();
  // Held first: a photo sent back on one board leaves every board nobody holds
  // (`swapRefused`), and this line's other marks would go with it.
  for (const { film, marks } of films)
    if (marks.length > 0) await holdBoard(sb as never, film.board, who.me);
  for (const { film, marks } of films) {
    const { data: b } = await sb
      .from('film_boards')
      .select('state, photo_ids')
      .eq('id', film.board)
      .maybeSingle();
    if (b?.state !== 'review' || (b.photo_ids as string[]).join() !== film.photoIds.join()) {
      console.log(
        `skip ${film.slug} — its board is ${b?.state ?? 'gone'} or changed since the page`,
      );
      continue;
    }
    try {
      if (marks.length === 0) {
        const { swapping } = await passBoard(sb as never, film.board, who.me, who.userId);
        console.log(
          `pass ${film.slug} — ${swapping ? 'a photo refused elsewhere is swapped first' : 'rendering, then on show'}`,
        );
      } else {
        await sendBack(
          sb as never,
          film.board,
          who.me,
          who.userId,
          marks.map((m) => ({ ...m, note: `marked on ${answer.page}` })),
        );
        console.log(
          `back ${film.slug} — shot${marks.length === 1 ? '' : 's'} ${marks.map((m) => m.position).join(', ')} out; planned again`,
        );
      }
    } catch (err) {
      console.log(`FAIL ${film.slug} — ${err instanceof Error ? err.message : err}`);
    }
  }
}

const [command, line] = argv;
(command === 'page'
  ? makePage()
  : command === 'apply' && line
    ? apply(line)
    : Promise.reject(new Error('photo:review page | photo:review apply "<line>"'))
).catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
