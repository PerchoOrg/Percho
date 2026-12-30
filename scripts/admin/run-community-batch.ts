/**
 * Build community films for a list of slugs with the existing pipeline, and
 * print ONE line per community — nothing else.
 *
 * Owner 2026-12-02, on why the 50-community batch cost so much: 「用现有的管线
 * 调用不同的api就好了 最后我再审核」. The research, the photo judging and the
 * film are Gemini / Places / the render worker's job; nobody looks at contact
 * sheets in between. He reviews the finished films.
 *
 * Two modes:
 *   pnpm tour:batch <slug…> --triage
 *     research → resolve → photos → ingest → listings → schools → tag (Gemini grounding, Places,
 *     the tagger and filter), then counts the photos kept from the community's
 *     OWN places — the objective answer to "is there in-community footage",
 *     which a 56-agent web-research workflow used to answer at ~150K tokens a
 *     community.
 *   pnpm tour:batch <slug…>
 *     the whole pipeline to an assembled film. Its `explore` step (phase527)
 *     builds the Explore page and the card's figures and sets a cover, and
 *     fails the community — before its film is cut — when the page is
 *     incomplete. The batch ends with `community:audit` over what it built.
 *     Films are cut OFF AIR (phase841): `pnpm film:review page <name> <slug…>`
 *     builds the owner's review page and `pnpm film:review live <slug…>` puts
 *     a film on show, on his word.
 *
 * In batches the owner reviews before the render (phase1029 — 「批量跑 每次我
 * 批量review 照片和编排 在渲染视频之前 approve之后再出视频加配音」). Since phase1032
 * `--board` (and a city's plan stage) also puts each film on the /review
 * queue, where several reviewers pass it or send shots back:
 *   pnpm tour:batch <slug…> --board
 *     research → plan, nothing rendered; `pnpm film:review board <name>
 *     <slug…>` then shows him every film's photos in order with its lines.
 *   pnpm tour:batch <slug…> --render
 *     generate → explore → assemble on the plan he saw (not planned again),
 *     off air; `film:review page` and `… live` as above.
 *   pnpm tour:batch <slug…> --replan
 *     the film on show mended (phase1069.4 — owner: 「检查有没有照片变动 如果
 *     没有 就不需要调用opus」, 「只对那一个模块的视频 编排 配音变动但是不改变
 *     其它部分」): only the shots whose photo was rejected since it was cut are
 *     filled again, as a send-back fills them (`plan --replace`), and only
 *     their sections' lines are written; every other shot, line and recording
 *     stays. A film with nothing rejected is skipped — no call, no board.
 *   pnpm tour:batch <slug…> --replan --grow
 *     the same, and grown (phase1069.7 — 「大部分tour新增好的素材 而不是减少很多」):
 *     nearby places with a strong picture the film does not show come in, to
 *     the length the material asks for (`growShots`).
 *   pnpm tour:batch <slug…> --replan --supplement <file>
 *     the film supplemented (phase1069.8 — owner: 「对以前的片子增补哪些曾经被认为
 *     是拒绝的照片 但是在新规则和人工校准下是可以用的 而不是删掉新拒绝的照片 但是
 *     如果照片确实有问题 让我review 我来决定」): every shot kept, a rejected one
 *     too — the board's note names those for the reviewer — and only the listed
 *     photos added (`scripts/admin/data/returned-photos-2026-12-19.json`: those
 *     the re-judge returned, and the owner's own keeps).
 *   pnpm tour:batch <slug…> --replan --fill
 *     a film told from its script given more pictures (phase1253 — owner on
 *     the films that play 14: 「补之前内容不足的」): every line, recording and
 *     shot kept; a still held past five seconds shares its words with another
 *     picture of its place (`fillLines`). No writer is called. A film that
 *     gains nothing opens no board.
 *   pnpm tour:batch <slug…> --replan --whole
 *     the film arranged again from the photos as they are judged now
 *     (phase1069 — 「不要重来research 就只是编排部分」): `tag,plan` on that
 *     film's own run, nothing before them, so no Google call; a section that
 *     shows the same photos keeps its line (`--keep-lines`). A plan with the
 *     same shots as the film on show opens no board and its run is put back
 *     as it was; any other goes on /review.
 *
 * City films (phase1022 — owner on the expansion plan: 「波次可以」):
 *   pnpm tour:batch <city-slug…> --city
 *     each city (added first with `pnpm city:add`) from research to `plan`,
 *     two at a time, nothing rendered: `pnpm film:review board <name>
 *     <slug…> --city` then shows the owner every film's photos in order
 *     (phase1017 — he reviews the photos before the render).
 *   pnpm tour:batch <city-slug…> --city --render
 *     plan → generate → assemble → page for cities whose boards he has seen,
 *     off air, no new Seedance clip.
 *   A city whose step fails stops there with its line (never retried); the
 *   others go on. The environment is the reference worktree's: a workspace's
 *   own `.env.local` goes stale (Canton lost a run to one, phase956).
 *
 * Options: --parallel N (default 3) for plan → assemble, which the render
 * workers bound; --api-parallel N (default 6; 24 with --board, a city's 2) for
 * research → tag, and to the plan with --board, which only waits on Gemini,
 * Places and Codex; --logs <dir> (default /tmp/tour-batch); --fresh
 * to research a community again (one researched before keeps its research).
 * Each community's full output goes to <logs>/<slug>.log; read it only when
 * its line says FAILED.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { failureOf } from '../../apps/web/lib/fmls-stats/board-try.js';

// `facts` straight after `research` (phase1307): asked for whether the research is new or carried.
const FIRST_HALF = 'research,facts,resolve,photos,ingest,listings,schools,tag,around';
const SECOND_HALF = 'plan,generate,explore,assemble';
/** A community film up to its plan — what the board shows — and the plan he saw, rendered. */
const TO_PLAN = `${FIRST_HALF},plan`;
// `facts` before the page is built: a no-op for a community asked at its board, the ask for one that never was.
const RENDER = 'generate,facts,explore,assemble';
/** The film on show arranged again on its own run: no research, no new material. */
const REPLAN = 'tag,plan';
/** A city film up to its plan — what the board shows — and from there to its page. */
const CITY_TO_PLAN =
  'research,resolve,profile,facts,photos,ingest,listings,tag,shots,tag,script,plan';
const CITY_RENDER = 'plan,generate,assemble,page';
/** The worktree whose `.env.local` and render Python are kept current. */
const REFERENCE = path.join(homedir(), 'Workspace', 'Percho');

/**
 * The reference worktree's environment for every variable this shell lacks,
 * and its render Python (the `fingerprint` step needs Pillow).
 */
function referenceEnv() {
  const file = path.join(REFERENCE, '.env.local');
  if (existsSync(file)) {
    for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
      const [, name, value] = m;
      if (name && value !== undefined && !process.env[name]) {
        process.env[name] = value.trim().replace(/^"|"$/g, '');
      }
    }
  }
  const python = path.join(REFERENCE, '.venv-render', 'bin', 'python');
  if (!process.env.PERCHO_PYTHON && existsSync(python)) process.env.PERCHO_PYTHON = python;
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Source .env.local first.`);
  return v;
}

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

function run(cmd: string, args: string[], log: string): Promise<number> {
  return new Promise((resolve) => {
    const out = createWriteStream(log, { flags: 'a' });
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(out);
    child.stderr.pipe(out);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

/** The last line each step printed (the tour script's own one-line summaries). */
function stepLines(log: string): Record<string, string> {
  const lines: Record<string, string> = {};
  for (const raw of readFileSync(log, 'utf8').split('\n')) {
    // Progress (`rendering 3 clip(s)…`) is drawn over with \r on the same
    // line; the step's verdict is what was drawn last.
    const m = raw.match(/^(\w+) … (.*)$/);
    if (m?.[1] && m[2] !== undefined)
      lines[m[1]] = (m[2].split('\r').pop() ?? '')
        .replace(/^\s*(rendering|enhancing|approved|cutting) [^…]*…\s*/, '')
        .trim();
  }
  return lines;
}

/**
 * Each planned film onto the /review queue (phase1032), where several people
 * review it — the board page `film:review board` writes is still there for
 * the owner. The newest run of each place is the one just planned.
 */
async function openBoards(
  // biome-ignore lint/suspicious/noExplicitAny: lib/review takes TourDb; this client is untyped
  sb: any,
  kind: 'community' | 'city',
  slugs: string[],
) {
  const { openBoard } = await import('../../apps/web/lib/review/boards.js');
  for (const slug of slugs) {
    const { data: place } = await sb
      .from(kind === 'city' ? 'cities' : 'communities')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();
    const { data: run } = place
      ? await sb
          .from(kind === 'city' ? 'city_tour_runs' : 'community_tour_runs')
          .select('id')
          .eq(kind === 'city' ? 'city_id' : 'community_id', place.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      : { data: null };
    if (!place || !run) {
      console.log(`     ${slug} — no board: no run found`);
      continue;
    }
    try {
      const b = await openBoard(sb, kind, place.id as string, run.id as string);
      console.log(`     ${slug} — on /review as board v${b.version}`);
    } catch (e) {
      console.log(`     ${slug} — no board: ${e instanceof Error ? e.message : e}`);
    }
  }
}

/** The platform film on show for a community: its run and its shots' photos, in order. */
async function filmOnShow(
  // biome-ignore lint/suspicious/noExplicitAny: untyped service client, as in openBoards
  sb: any,
  slug: string,
): Promise<{
  communityId: string;
  runId: string;
  photoIds: string[];
  /** The cut's clips and its narration — what its plan was when it was cut. */
  clips: unknown[];
  narration: unknown;
} | null> {
  const { OFF_AIR_AT } = await import('../../apps/web/lib/poi/tour-steps/assemble.js');
  const { data: community } = await sb
    .from('communities')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (!community) return null;
  const { data: film } = await sb
    .from('tour_assemblies')
    .select('run_id, ordered_clips, narration')
    .eq('community_id', community.id)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .neq('created_at', OFF_AIR_AT)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!film) return null;
  const clips = Array.isArray(film.ordered_clips) ? film.ordered_clips : [];
  return {
    communityId: community.id as string,
    runId: film.run_id as string,
    photoIds: clips.map((c: { photo_id?: unknown }) => String(c.photo_id ?? '')),
    clips,
    narration: film.narration,
  };
}

/** The film's photos rejected since it was cut — everywhere, or for this community. */
async function rejectedIn(
  // biome-ignore lint/suspicious/noExplicitAny: untyped service client, as in openBoards
  sb: any,
  film: { communityId: string; photoIds: string[] },
): Promise<string[]> {
  const ids = [...new Set(film.photoIds.filter(Boolean))];
  const out = new Set<string>();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const [{ data: everywhere }, { data: here }] = await Promise.all([
      sb.from('poi_photos').select('id').in('id', chunk).eq('status', 'rejected'),
      sb
        .from('community_poi_photos')
        .select('poi_photo_id')
        .eq('community_id', film.communityId)
        .in('poi_photo_id', chunk)
        .eq('status', 'rejected'),
    ]);
    for (const r of everywhere ?? []) out.add(r.id as string);
    for (const r of here ?? []) out.add(r.poi_photo_id as string);
  }
  return film.photoIds.filter((id) => out.has(id));
}

async function main() {
  const argv = process.argv.slice(2);
  const triage = argv.includes('--triage');
  const fresh = argv.includes('--fresh');
  const city = argv.includes('--city');
  const render = argv.includes('--render');
  const board = argv.includes('--board');
  const replan = argv.includes('--replan');
  if (city || board || render || replan) referenceEnv();
  const parallel = Number(flag(argv, 'parallel') ?? (city ? 2 : 3));
  // A board is ~27 minutes of waiting on others. 24 at once is what kept up with
  // the enlarging of every usable photo before the plan (phase1474); only the
  // film's own are enlarged since phase1550, so more may keep up now. Not measured.
  const apiParallel = Number(flag(argv, 'api-parallel') ?? (city ? 2 : board ? 24 : 6));
  const logs = flag(argv, 'logs') ?? '/tmp/tour-batch';
  const valued = new Set([
    flag(argv, 'parallel'),
    flag(argv, 'api-parallel'),
    flag(argv, 'logs'),
    flag(argv, 'supplement'),
  ]);
  const slugs = argv.filter((a) => !a.startsWith('--') && !valued.has(a));
  if (slugs.length === 0) {
    console.error(
      'Usage: pnpm tour:batch <slug…> [--triage | --board | --render | --replan] [--fresh] [--parallel N] [--api-parallel N] [--logs dir]\n       pnpm tour:batch <city-slug…> --city [--render]',
    );
    process.exit(1);
  }
  mkdirSync(logs, { recursive: true });
  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  );

  const results = new Map<string, { ok: boolean; line: string }>();
  const finish = (slug: string, code: number, stage: 'first' | 'second') => {
    const log = path.join(logs, `${slug}.log`);
    const s = stepLines(log);
    const said = Object.entries(s).find(([, v]) => v.startsWith('FAILED'));
    const ok = code === 0 && !said;
    // A step that died without a verdict of its own — an error thrown, a plan
    // refused after its count — is named with what the log says where it stops
    // (phase1304): "FAILED at start: exit 1" told the board loop nothing.
    const stopped = said || ok ? null : failureOf(readFileSync(log, 'utf8'));
    const failed: [string, string] | undefined =
      said ?? (stopped ? [stopped.step, stopped.why || `exit ${code}`] : undefined);
    if (ok && stage === 'first' && !triage && !city && !board) return true;
    const line = ok
      ? board
        ? `plan ${s.plan ?? '?'}`
        : city
          ? stage === 'first'
            ? `script ${s.script ?? '?'} | plan ${s.plan ?? '?'}`
            : `${s.assemble ?? '?'} | page ${s.page ?? '?'}`
          : triage
            ? `tag ${s.tag ?? '?'}`
            : `${render ? '' : `plan ${s.plan ?? '?'} | `}explore ${s.explore ?? '?'} | ${s.assemble ?? '?'}`
      : `FAILED at ${failed?.[0] ?? 'start'}: ${(failed?.[1] ?? `exit ${code}`).slice(0, 240)}`;
    results.set(slug, { ok, line });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${slug} — ${line}`);
    return ok;
  };
  const tour = (slug: string, steps: string, extra: string[] = []) =>
    run(
      'pnpm',
      [
        '--silent',
        'tour',
        slug,
        '--steps',
        steps,
        ...extra,
        ...(fresh ? ['--fresh'] : []),
        // A city's cut is always off air, and buys no new Seedance clip.
        ...(city ? ['--city', '--no-seedance'] : []),
        // Every batch film is cut off air (phase841): the owner reviews it on
        // `pnpm film:review page` and `… live` puts it on show.
        ...(steps === SECOND_HALF || steps === RENDER ? ['--off-air'] : []),
      ],
      path.join(logs, `${slug}.log`),
    );

  // Two stages, pipelined (phase524). The first half waits on Gemini and
  // Places, so it runs `apiParallel` wide; plan → assemble competes for the
  // render workers, so it runs `parallel` wide, picking up each community as
  // its first half lands.
  const firstQueue = [...slugs];
  const secondQueue: string[] = [];
  let firstRunning = Math.min(apiParallel, slugs.length);
  const first = async () => {
    for (let slug = firstQueue.shift(); slug; slug = firstQueue.shift()) {
      const code = await tour(slug, FIRST_HALF);
      if (finish(slug, code, 'first')) secondQueue.push(slug);
    }
    firstRunning -= 1;
  };
  const second = async () => {
    for (;;) {
      const slug = secondQueue.shift();
      if (slug) {
        finish(slug, await tour(slug, SECOND_HALF), 'second');
        continue;
      }
      if (firstRunning === 0) return;
      await new Promise((r) => setTimeout(r, 2_000));
    }
  };
  if (replan) {
    const { openBoard } = await import('../../apps/web/lib/review/boards.js');
    const whole = argv.includes('--whole');
    const grow = argv.includes('--grow');
    // `--fill`: every line and shot kept; a still held long shares its words
    // with another picture of its place (phase1253).
    const fill = argv.includes('--fill');
    // `--supplement <file>`: every shot kept, a rejected one too; only the
    // listed photos added (phase1069.8).
    const supplementFile = flag(argv, 'supplement');
    const queue = [...slugs];
    const worker = async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const film = await filmOnShow(sb, slug);
        if (!film) {
          console.log(`FAIL ${slug} — no film on show`);
          continue;
        }
        const { data: before } = await sb
          .from('community_tour_runs')
          .select('status, step_results')
          .eq('id', film.runId)
          .single();
        // A run planned again after its film was cut (never rendered) no longer
        // holds that film's plan: put the film's back first, so what is kept
        // is what plays (phase1069.8 — Millcroft's run held an old plan with
        // four chains in it, nine of the film's shots not).
        {
          const photosNow =
            (before?.step_results as { photos?: Record<string, unknown> } | null)?.photos ?? {};
          const plannedNow = ((photosNow.shots as Array<{ photo_id?: string }> | undefined) ?? [])
            .map((sh) => String(sh.photo_id ?? ''))
            .join();
          const narration = film.narration as { sections?: unknown[] } | null;
          if (plannedNow !== film.photoIds.join() && narration?.sections?.length) {
            const put = await sb
              .from('community_tour_runs')
              .update({
                step_results: {
                  ...(before?.step_results as Record<string, unknown>),
                  photos: { ...photosNow, shots: film.clips, narration },
                },
              })
              .eq('id', film.runId);
            if (put.error) {
              console.log(
                `FAIL ${slug} — its plan is not its film's, and could not be put back: ${put.error.message}`,
              );
              continue;
            }
          }
        }
        let rejected: string[] = [];
        if (supplementFile) {
          // A photo the latest rule calls unusable leaves the film (owner
          // 2026-12-20: 「红的确实有问题 不能用」), filled from the same place or
          // kind where it can be.
          rejected = await rejectedIn(sb, film);
        } else if (!whole && !fill) {
          rejected = await rejectedIn(sb, film);
          if (rejected.length === 0 && !grow) {
            console.log(`skip ${slug} — nothing in the film is rejected; no call, no board`);
            continue;
          }
        }
        const code = await tour(
          slug,
          whole ? REPLAN : 'plan',
          fill
            ? ['--run', film.runId, '--fill']
            : supplementFile
              ? [
                  '--run',
                  film.runId,
                  '--supplement',
                  supplementFile,
                  ...(rejected.length ? ['--replace', rejected.join(',')] : []),
                ]
              : whole
                ? ['--run', film.runId, '--keep-lines']
                : [
                    '--run',
                    film.runId,
                    ...(rejected.length ? ['--replace', rejected.join(',')] : []),
                    ...(grow ? ['--grow'] : []),
                  ],
        );
        if (!finish(slug, code, 'first')) continue;
        const { data: after } = await sb
          .from('community_tour_runs')
          .select('step_results')
          .eq('id', film.runId)
          .single();
        const photos =
          (
            after?.step_results as {
              photos?: {
                shots?: Array<{ photo_id?: string }>;
                kept?: { replaced?: number[]; emptied?: number[]; added?: number[] };
                narration?: { segments?: unknown[]; kept?: number; sections?: unknown[] };
              };
            } | null
          )?.photos ?? {};
        const ids = (photos.shots ?? []).map((s) => String(s.photo_id ?? ''));
        const shown = new Set(film.photoIds);
        const fresh = ids.filter((id) => !shown.has(id)).length;
        const lines = `${photos.narration?.kept ?? 0} of ${photos.narration?.sections?.length ?? 0} sections' lines kept`;
        const planned = (
          (before?.step_results as { photos?: { shots?: Array<{ photo_id?: string }> } } | null)
            ?.photos?.shots ?? []
        ).map((s) => String(s.photo_id ?? ''));
        if (
          ids.join() === film.photoIds.join() ||
          ((grow || supplementFile || fill) && ids.join() === planned.join())
        ) {
          // Nothing to look at: the run goes back to the plan the film was cut from.
          const put = await sb
            .from('community_tour_runs')
            .update({ status: before?.status, step_results: before?.step_results })
            .eq('id', film.runId);
          console.log(
            put.error
              ? `FAIL ${slug} — same shots, but the run was not put back: ${put.error.message}`
              : `same ${slug} — ${fill ? 'no still held long has another picture of its place' : grow ? 'nothing to add or fill' : `the ${ids.length} shots on show`}; no board`,
          );
          continue;
        }
        const replaced = photos.kept?.replaced ?? [];
        const emptied = photos.kept?.emptied ?? [];
        const grown = photos.kept?.added ?? [];
        const added = ids.flatMap((id, i) => (shown.has(id) ? [] : [i + 1]));
        const what = whole
          ? `${ids.length} shots (was ${film.photoIds.length}), ${fresh} new`
          : fill
            ? `${added.length} added under the film's own lines — ${film.photoIds.length} → ${ids.length} shots`
            : supplementFile
              ? `${grown.length} added, ${rejected.length} unusable out (${replaced.length} filled) — ${film.photoIds.length} → ${ids.length} shots`
              : `${replaced.length ? `shot${replaced.length === 1 ? '' : 's'} ${replaced.join(', ')} filled again` : 'nothing filled again'}${emptied.length ? `, ${emptied.length} left out` : ''}${grow ? `, ${grown.length} added (${film.photoIds.length} → ${ids.length} shots)` : ''}`;
        try {
          const b = await openBoard(
            sb,
            'community',
            film.communityId,
            film.runId,
            whole
              ? null
              : fill
                ? `Every line and its recording kept. ${added.length} picture(s) added under them, each beside another picture of its place: shot${added.length === 1 ? '' : 's'} ${added.join(', ')}.`
                : supplementFile
                  ? `Supplemented: ${grown.length} usable photo(s) added (shots ${grown.join(', ') || '—'})${rejected.length ? `; ${rejected.length} unusable taken out (${replaced.length} filled from the same place or kind, ${emptied.length} left out)` : ''}; ${lines}.`
                  : grow
                    ? `Every shot kept; rejected ones filled again, new nearby places added (${what}); ${lines}.`
                    : `Only the shots rejected since the film was cut were filled again (${what}); ${lines}.`,
          );
          console.log(`ok   ${slug} — ${what}; ${lines} | board v${b.version}`);
        } catch (e) {
          console.log(`FAIL ${slug} — planned, no board: ${e instanceof Error ? e.message : e}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(apiParallel, slugs.length) }, worker));
    return;
  }
  if (city) {
    // One stage a call: to the plan (the board is next), or the render.
    const queue = [...slugs];
    const worker = async () => {
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const code = await tour(slug, render ? CITY_RENDER : CITY_TO_PLAN);
        finish(slug, code, render ? 'second' : 'first');
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(render ? parallel : apiParallel, slugs.length) }, worker),
    );
    const ready = slugs.filter((s) => results.get(s)?.ok);
    if (!render && ready.length > 0) {
      await openBoards(sb, 'city', ready);
      console.log(`\nnext: pnpm film:review board <name> ${ready.join(' ')} --city`);
    }
    return;
  }
  if (board || render) {
    // One stage a call, as a city's: to the plan (the board is next), or the
    // render of the plan the owner saw. A board opens as its plan lands, not
    // when the last of the batch has (phase1474).
    const queue = [...slugs];
    const worker = async (_: unknown, i: number) => {
      // Past the first six, one more board every 20 s: 24 begun together ask
      // Google for a thousand photos in the same minute, and it refuses past ~500.
      if (board && i > 5) await new Promise((r) => setTimeout(r, (i - 5) * 20_000));
      for (let slug = queue.shift(); slug; slug = queue.shift()) {
        const code = await tour(slug, render ? RENDER : TO_PLAN);
        const ok = finish(slug, code, render ? 'second' : 'first');
        if (ok && board) await openBoards(sb, 'community', [slug]);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(render ? parallel : apiParallel, slugs.length) }, worker),
    );
    const ready = slugs.filter((s) => results.get(s)?.ok);
    if (ready.length === 0) return;
    console.log(
      board
        ? `\nnext: pnpm film:review board <name> ${ready.join(' ')}`
        : `\nnext: pnpm film:review page <name> ${ready.join(' ')}`,
    );
    return;
  }
  await Promise.all([
    ...Array.from({ length: firstRunning }, first),
    ...(triage ? [] : Array.from({ length: Math.min(parallel, slugs.length) }, second)),
  ]);

  const done = slugs.filter((s) => results.get(s)?.ok);

  if (triage) {
    // Photos kept from the community's own places (the `amenities` bucket:
    // pool, clubhouse, gate, lake) — the footage a film cannot be built without.
    console.log('\nin-community photos kept after tag + filter:');
    for (const slug of done) {
      const { data: c } = await sb.from('communities').select('id, city').eq('slug', slug).single();
      if (!c) continue;
      const { data: links } = await sb
        .from('community_pois')
        .select('poi_id')
        .eq('community_id', c.id)
        .eq('intent_bucket', 'amenities')
        .neq('status', 'rejected');
      const ids = (links ?? []).map((l) => l.poi_id as string);
      let kept = 0;
      for (let i = 0; i < ids.length; i += 100) {
        const { count } = await sb
          .from('poi_photos')
          .select('id', { count: 'exact', head: true })
          .in('poi_id', ids.slice(i, i + 100))
          .neq('status', 'rejected');
        kept += count ?? 0;
      }
      console.log(`  ${slug} (${c.city ?? '?'}): ${kept} from ${ids.length} own place(s)`);
    }
    return;
  }

  if (done.length === 0) return;
  // The same check the `explore` step made, once more over the whole batch:
  // one line per community that is not complete, nothing when all are.
  const code = await run(
    'pnpm',
    ['--silent', 'community:audit', ...done],
    path.join(logs, '_audit.log'),
  );
  console.log(
    code === 0
      ? `ok   explore pages complete (${done.length})`
      : `FAIL explore pages — see ${path.join(logs, '_audit.log')}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
