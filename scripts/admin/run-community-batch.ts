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
 * Options: --parallel N (default 3) for plan → assemble, which the render
 * workers bound; --api-parallel N (default 6) for research → tag, which only
 * waits on Gemini and Places; --logs <dir> (default /tmp/tour-batch); --fresh
 * to research a community again (one researched before keeps its research).
 * Each community's full output goes to <logs>/<slug>.log; read it only when
 * its line says FAILED.
 *
 * Runs as service role from scripts/admin/, invoked by hand (CLAUDE.md §3).
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const FIRST_HALF = 'research,resolve,photos,ingest,listings,schools,tag,around';
const SECOND_HALF = 'plan,generate,explore,assemble';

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
        .replace(/^\s*(rendering|enhancing|approved) [^…]*…\s*/, '')
        .trim();
  }
  return lines;
}

async function main() {
  const argv = process.argv.slice(2);
  const triage = argv.includes('--triage');
  const fresh = argv.includes('--fresh');
  const parallel = Number(flag(argv, 'parallel') ?? 3);
  const apiParallel = Number(flag(argv, 'api-parallel') ?? 6);
  const logs = flag(argv, 'logs') ?? '/tmp/tour-batch';
  const valued = new Set([flag(argv, 'parallel'), flag(argv, 'api-parallel'), flag(argv, 'logs')]);
  const slugs = argv.filter((a) => !a.startsWith('--') && !valued.has(a));
  if (slugs.length === 0) {
    console.error(
      'Usage: pnpm tour:batch <slug…> [--triage] [--fresh] [--parallel N] [--api-parallel N] [--logs dir]',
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
    const s = stepLines(path.join(logs, `${slug}.log`));
    const failed = Object.entries(s).find(([, v]) => v.startsWith('FAILED'));
    const ok = code === 0 && !failed;
    if (ok && stage === 'first' && !triage) return true;
    const line = ok
      ? triage
        ? `tag ${s.tag ?? '?'}`
        : `plan ${s.plan ?? '?'} | explore ${s.explore ?? '?'} | ${s.assemble ?? '?'}`
      : `FAILED at ${failed?.[0] ?? 'start'}: ${(failed?.[1] ?? `exit ${code}`).slice(0, 160)}`;
    results.set(slug, { ok, line });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${slug} — ${line}`);
    return ok;
  };
  const tour = (slug: string, steps: string) =>
    run(
      'pnpm',
      [
        '--silent',
        'tour',
        slug,
        '--steps',
        steps,
        ...(fresh ? ['--fresh'] : []),
        // Every batch film is cut off air (phase841): the owner reviews it on
        // `pnpm film:review page` and `… live` puts it on show.
        ...(steps === SECOND_HALF ? ['--off-air'] : []),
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
