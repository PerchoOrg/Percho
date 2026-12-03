/**
 * Make the film of every Spotlight an agent has asked for (phase556).
 *
 * Owner 2026-12-02, on two Nottingham Gate Spotlights that sat `submitted`
 * with nobody told: 「为啥不自动开始跑？」. Submitting only changed a status;
 * the cut was an operator's two commands. This runs them, and does nothing
 * when no Spotlight is waiting.
 *
 * launchd keeps `pnpm spotlights --watch` running (`com.percho.spotlights.plist`):
 * it looks every two minutes and never ends, and when something is waiting it
 * runs `pnpm spotlights` as a process of its own. Until phase605 launchd was
 * asked to start this every five minutes instead, and on this Mac it did so
 * once: `launchctl print` read `runs = 1` and `pended nondemand spawn =
 * interval` ten hours after loading — the same held-back start the share cuts
 * met (phase599.1). Nothing was waiting in those hours; the next Spotlight
 * submitted would have waited for good.
 *
 * For each `submitted` Spotlight with no cut, oldest first, one at a time:
 *   1. a run of its own, stamped `step_results.spotlight` — the plan keeps the
 *      community act to that agent's material — with the community's last
 *      research carried over, so a second agent's film pays for none
 *   2. `ingest-agent-film.ts`
 *   3. `pnpm tour <slug> --run … --agent-film …` through to `assemble`
 * The render worker points the Spotlight at the finished cut. It stays
 * `submitted`: buyers see nothing until the super admin presses Activate
 * (phase555; `playingCuts` in lib/feed/vertical-videos.ts is the gate).
 *
 * One attempt per Spotlight. A run that fails stays as it is for a person to
 * read — a retry every five minutes would spend Gemini, Places and narration
 * on the same failure all day. `--film <id>` runs one again, on its own run.
 *
 * At most MAX_PER_DAY automatic films in any 24 hours; the rest wait.
 *
 * Not covered: "Make a new version" on a live Spotlight (`remake_requested_at`)
 * — still a hand re-cut.
 *
 * Usage, from apps/web:
 *   pnpm spotlights                 # whatever is waiting
 *   pnpm spotlights --film <id>     # this one, again
 *   pnpm spotlights --watch         # keep looking, for good (launchd)
 *
 * Runs with the service role from scripts/admin/ (CLAUDE.md §3).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const MAX_PER_DAY = 6;
const LOOK_EVERY_MS = 2 * 60_000;
/** No `ingest`: the community's website is not in a Spotlight's film. */
const STEPS = 'research,resolve,photos,tag,plan,generate,explore,assemble';

// Fill missing vars from .env.local (run from apps/web, as the usage says).
for (const p of ['../../.env.local', '.env.local']) {
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not found in .env.local');
  process.exit(1);
}
const sb = createClient(url, key);

const stamp = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const say = (line: string) => console.log(`${stamp()} ${line}`);

function pnpm(args: string[]): boolean {
  return spawnSync('pnpm', ['--silent', ...args], { stdio: 'inherit' }).status === 0;
}

async function runOf(filmId: string): Promise<string | null> {
  const { data } = await sb
    .from('community_tour_runs')
    .select('id')
    .eq('step_results->spotlight->>agent_film_id', filmId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

async function startedToday(): Promise<number> {
  const { count } = await sb
    .from('community_tour_runs')
    .select('id', { count: 'exact', head: true })
    .not('step_results->spotlight', 'is', null)
    .gte('created_at', new Date(Date.now() - 24 * 3600_000).toISOString());
  return count ?? 0;
}

/** A run for this Spotlight, starting from what the community's last run learned. */
async function createRun(filmId: string, communityId: string): Promise<string> {
  const { data: earlier } = await sb
    .from('community_tour_runs')
    .select('research:step_results->agent_research')
    .eq('community_id', communityId)
    .not('step_results->agent_research', 'is', null)
    .order('created_at', { ascending: false })
    .limit(5);
  // Only a research that worked: the step refuses a failed one and pays again
  // (Nottingham Gate's second Spotlight, phase556.1).
  const research = (earlier ?? [])
    .map((r) => r.research as { agents?: Record<string, { ok?: boolean }> } | null)
    .find((r) => Object.values(r?.agents ?? {}).some((a) => a?.ok));
  const { data, error } = await sb
    .from('community_tour_runs')
    .insert({
      community_id: communityId,
      step_results: {
        spotlight: { agent_film_id: filmId },
        ...(research ? { agent_research: research } : {}),
      },
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`could not create run: ${error?.message}`);
  return data.id;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--watch')) {
    for (;;) {
      const { count } = await sb
        .from('agent_films')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'submitted')
        .is('assembly_id', null);
      if (count) spawnSync('pnpm', ['--silent', 'spotlights'], { stdio: 'inherit' });
      await new Promise((done) => setTimeout(done, LOOK_EVERY_MS));
    }
  }
  const only = argv.includes('--film') ? argv[argv.indexOf('--film') + 1] : undefined;

  let query = sb
    .from('agent_films')
    .select('id, community_id, agents(name), communities(slug, name)')
    .eq('status', 'submitted')
    .order('submitted_at', { ascending: true });
  query = only ? query.eq('id', only) : query.is('assembly_id', null);
  const { data: films, error } = await query;
  if (error) throw new Error(error.message);

  for (const film of films ?? []) {
    const community = film.communities as unknown as { slug: string; name: string };
    const agent = (film.agents as unknown as { name: string } | null)?.name ?? 'an agent';
    let runId = await runOf(film.id);
    if (!only) {
      // Tried already, or being cut by hand.
      if (runId) continue;
      const { count } = await sb
        .from('tour_assemblies')
        .select('id', { count: 'exact', head: true })
        .eq('agent_film_id', film.id);
      if (count) continue;
      if ((await startedToday()) >= MAX_PER_DAY) {
        say(`${MAX_PER_DAY} Spotlights started in the last 24 h — the rest wait`);
        return;
      }
    }
    runId ??= await createRun(film.id, film.community_id);
    say(`${community.name}, by ${agent} — Spotlight ${film.id}, run ${runId}`);

    const ok =
      pnpm(['tsx', '../../scripts/admin/ingest-agent-film.ts', film.id]) &&
      pnpm(['tour', community.slug, '--run', runId, '--agent-film', film.id, '--steps', STEPS]);
    say(
      ok
        ? `${community.name}: cut queued — it waits for Activate on its Spotlight page`
        : `${community.name}: FAILED — not retried; fix, then pnpm spotlights --film ${film.id}`,
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
