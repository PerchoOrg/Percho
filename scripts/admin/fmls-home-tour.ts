/**
 * Film an FMLS listing without any AI — the only home tour the licence allows.
 *
 * FMLS licence §3.7 forbids using Licensed Data with any AI technology and §3.4
 * forbids handing it to a third party; on 2026-10-08 FMLS approved exactly one
 * kind of video: pan and zoom over UNMODIFIED photos. The normal home-tour
 * pipeline breaks that three ways — `tag` sends every photo to Gemini, `plan`
 * builds the cut from those tags, and the plan gives the hero to Seedance (and
 * some shots to DepthFlow, whose depth map is a model). So this script skips
 * tag and plan and writes the shot list itself, from FMLS's own data:
 *
 *   - Order: the listing agent's gallery order (`sort_order` = FMLS `Order`).
 *   - Selection: SHOTS photos evenly spaced through the gallery, first photo
 *     always included — a rule, not a judgement about what a photo shows.
 *   - Motion: Ken Burns only, on both canvases. The first photo gets a longer,
 *     slower push as the opening, where other tours have their Seedance shot.
 *   - Source: the photo as imported. The import marks every FMLS photo
 *     `enhanced_status = 'rejected'` so the enhance pass never touches it; this
 *     refuses to run if any photo has another state.
 *
 * From there it drives the shared generate → assemble steps (no narration —
 * a home tour has none — and music picked by `chooseListingBgm`, which reads
 * price and year built, not the photos).
 *
 * Owner 2026-12-01: 914 Meadow Club Court (Rivermoore Park), 「按合规开始」.
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/fmls-home-tour.ts <listing-id> [--dry-run]
 */
import { createClient } from '@supabase/supabase-js';
import { runAssembleAllSurfaces } from '../../apps/web/lib/poi/listing-tour-steps/assemble';
import { runGenerateAllSurfaces } from '../../apps/web/lib/poi/listing-tour-steps/generate';
import {
  type ListingRunRow,
  type ListingShot,
  type TourDb,
  asJson,
  getListingRun,
  plannedShots,
} from '../../apps/web/lib/poi/listing-tour-steps/shared';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY)
  throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required');

const listingArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!listingArg) throw new Error('usage: fmls-home-tour <listing-id> [--dry-run]');
const listingId: string = listingArg;
const DRY = process.argv.includes('--dry-run');
const sb = createClient(URL, KEY) as unknown as TourDb;

/** The usual length of a home tour's plan (~15 shots, ~45 s). */
const SHOTS = 15;
const OPENING_S = 5.0;
const SHOT_S = 3.0;
/** Cycled after the opening so no two neighbouring shots share a move. */
const MOVES = ['push_pan_lr', 'pull_back', 'pan_rl', 'push_in', 'push_pan_rl', 'pan_lr', 'tilt_td'];

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `n` indices spread evenly over 0..len-1, always starting at 0. */
function evenlySpaced(len: number, n: number): number[] {
  if (len <= n) return Array.from({ length: len }, (_, i) => i);
  return Array.from({ length: n }, (_, i) => Math.round((i * (len - 1)) / (n - 1)));
}

function shotFor(photoId: string, i: number): ListingShot {
  const opening = i === 0;
  const move = opening ? 'push_in_slow' : (MOVES[(i - 1) % MOVES.length] ?? 'push_in');
  const clip = { engine: 'kenburns' as const, move, prompt: null, ai_generated: false };
  return {
    photo_id: photoId,
    sort_order: i,
    duration_s: opening ? OPENING_S : SHOT_S,
    room_type: null,
    is_hero: opening,
    mode: move,
    surfaces: { ios: clip, web: clip },
  };
}

async function main() {
  const { data: listing } = await sb
    .from('listings')
    .select('id, address, source, status')
    .eq('id', listingId)
    .maybeSingle();
  const l = listing as { id: string; address: string; source: string; status: string } | null;
  if (!l) throw new Error(`listing ${listingId} not found`);
  if (l.source !== 'fmls_bridge') throw new Error(`${l.address} is not an FMLS listing`);

  const { data: photoRows } = await sb
    .from('listing_photos')
    .select('id, sort_order, enhanced_status, tagged_at')
    .eq('listing_id', l.id)
    .order('sort_order');
  const photos = (photoRows ?? []) as Array<{
    id: string;
    sort_order: number;
    enhanced_status: string | null;
    tagged_at: string | null;
  }>;
  if (photos.length < 3) throw new Error(`${l.address}: ${photos.length} photo(s), too few`);
  const touched = photos.filter((p) => p.enhanced_status !== 'rejected' || p.tagged_at);
  if (touched.length > 0) {
    throw new Error(
      `${l.address}: ${touched.length} photo(s) enhanced or tagged — an FMLS photo stays as imported`,
    );
  }

  const picked = evenlySpaced(photos.length, SHOTS).flatMap((i) => photos[i] ?? []);
  const shots = picked.map((p, i) => shotFor(p.id, i));
  log(`${l.address}: ${shots.length} of ${photos.length} photos, FMLS order`);
  for (const [i, s] of shots.entries()) {
    log(`  FMLS #${picked[i]?.sort_order} ${s.mode} ${s.duration_s}s ${s.photo_id}`);
  }
  log(`  length ≈ ${shots.reduce((t, s) => t + s.duration_s, 0)} s`);
  if (DRY) return;

  const { data: created, error } = await sb
    .from('listing_tour_runs')
    .insert({
      listing_id: l.id,
      status: 'planning',
      step_results: asJson({
        plan: {
          shots,
          dropped: [],
          style: 'fmls-no-ai',
          ran_at: new Date().toISOString(),
        },
      }),
    })
    .select('id, listing_id, status, step_results')
    .single();
  if (error) throw new Error(`run insert: ${(error as { message: string }).message}`);
  const run = created as ListingRunRow;
  log(`run ${run.id}`);

  const gen = (await runGenerateAllSurfaces(sb, run)) as { error?: string; message?: string };
  if (gen.error) throw new Error(gen.message ?? gen.error);
  log('clips queued', JSON.stringify(gen));

  const ids = shots.map((s) => s.photo_id);
  const until = Date.now() + 60 * 60_000;
  for (;;) {
    const { data } = await sb
      .from('listing_photo_clips')
      .select('listing_photo_id, surface, status')
      .in('listing_photo_id', ids);
    const rows = (data ?? []) as Array<{ status: string }>;
    const ready = rows.filter((r) => r.status === 'ready').length;
    const inFlight = rows.filter((r) => r.status === 'pending' || r.status === 'processing').length;
    log(`  clips ${ready}/${ids.length * 2}`);
    if (inFlight === 0 || Date.now() > until) break;
    await sleep(20_000);
  }

  const latest = (await getListingRun(sb, run.id)) as ListingRunRow;
  if (plannedShots(latest).length === 0) throw new Error('plan vanished from the run');
  const asm = (await runAssembleAllSurfaces(sb, latest, true)) as {
    error?: string;
    message?: string;
    notReady?: number;
  };
  if (asm.error) throw new Error(asm.message ?? asm.error);
  log(`assembling both canvases${asm.notReady ? ` (${asm.notReady} short)` : ''}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
