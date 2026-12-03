/**
 * Find the subject of each photo in a community's film, and (with --recut)
 * render its clips around it and cut the film again (phase600).
 *
 * The `generate` step does the finding for every new cut. This is for a film
 * that is already live: the owner asked that a photo's subject — the gate, the
 * name on it — never be lost off the side of the frame, and the films made
 * before that have no boxes.
 *
 * One film at a time (`--slug`), on purpose: the owner names a batch after he
 * has seen one.
 *
 *   · Finding costs one flash-lite call per photo not yet answered (~$0.0003).
 *     A photo tagged since phase601 was answered in its tag call and costs
 *     nothing here.
 *   · --recut re-renders the Ken Burns / DepthFlow clips of the boxed photos
 *     (local, free) and re-assembles the shipped cut verbatim once they are
 *     ready — the render worker queues that. Seedance clips are never re-made.
 *     Narration lines are read back from the store, not voiced again.
 *
 *   pnpm --filter @percho/web exec tsx ../../scripts/admin/subject-boxes.ts --slug <community> [--recut]
 */
import {
  asSubjectBox,
  centredFrameCuts,
  findSubjectBoxes,
  requeueClipsForBox,
} from '@/lib/poi/subject-box';
import { createServiceClient } from '@/lib/supabase/server';

const argv = process.argv.slice(2);
const slugFlag = argv.indexOf('--slug');
const SLUG = slugFlag >= 0 ? argv[slugFlag + 1] : undefined;
const RECUT = argv.includes('--recut');
if (!SLUG) {
  console.error('Usage: --slug <community-slug> [--recut]');
  process.exit(1);
}

interface Clip {
  photo_id?: string;
  engine?: string;
  label?: string;
}

async function main() {
  const sb = createServiceClient();
  const { data: community } = await sb
    .from('communities')
    .select('id, name')
    .eq('slug', SLUG as string)
    .maybeSingle();
  if (!community) throw new Error(`no community "${SLUG}"`);

  // Percho's own film: the newest ready cut that is not an agent's Spotlight.
  const { data: film } = await sb
    .from('tour_assemblies')
    .select('id, created_at, ordered_clips')
    .eq('community_id', community.id)
    .eq('status', 'ready')
    .is('agent_film_id', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!film) throw new Error(`${community.name} has no ready film`);
  const clips = (Array.isArray(film.ordered_clips) ? film.ordered_clips : []) as Clip[];
  const ids = [...new Set(clips.map((c) => c.photo_id).filter((id): id is string => !!id))];

  const run = await findSubjectBoxes(sb, ids);
  console.log(
    `${community.name}: ${clips.length} clips, ${ids.length} photos — model: ${run.found} boxed, ${run.none} no subject, ${run.skipped} not asked, ${run.failed} failed`,
  );

  const { data: photos } = await sb
    .from('poi_photos')
    .select('id, width_px, height_px, subject_box, subject_box_source')
    .in('id', ids);
  const { data: paid } = await sb
    .from('photo_clips')
    .select('photo_id')
    .in('photo_id', ids)
    .eq('engine', 'seedance')
    .eq('status', 'ready');
  const byId = new Map((photos ?? []).map((p) => [p.id, p]));
  const seedance = new Set((paid ?? []).map((r) => r.photo_id));

  const toRender: string[] = [];
  let cut = 0;
  for (const [i, c] of clips.entries()) {
    const p = c.photo_id ? byId.get(c.photo_id) : undefined;
    const box = asSubjectBox(p?.subject_box);
    let note = 'no box';
    if (p && box) {
      const lost = centredFrameCuts(box, p.width_px ?? 0, p.height_px ?? 0);
      if (lost) cut += 1;
      // The assembler plays a ready Seedance clip over the local one.
      const plays = seedance.has(p.id) ? 'seedance' : (c.engine ?? 'kenburns');
      if (plays === 'seedance' || plays === 'footage') note = `${plays} — not re-made`;
      else {
        note = lost ? 'subject was cut — re-render' : 'subject was in frame — re-render';
        toRender.push(p.id);
      }
      note += ` [${p.subject_box_source} ${box.map((n) => n.toFixed(2)).join(',')}]`;
    }
    console.log(
      `  ${String(i + 1).padStart(2)} ${(c.label ?? '').slice(0, 34).padEnd(34)} ${(c.engine ?? '').padEnd(9)} ${note}`,
    );
  }
  console.log(`${cut} clip(s) had part of their subject outside a centred frame.`);

  if (!RECUT) {
    console.log('Dry: nothing queued. Add --recut to render and re-assemble.');
    return;
  }
  let requeued = 0;
  for (const id of new Set(toRender)) requeued += await requeueClipsForBox(sb, id);
  console.log(
    `${requeued} clip(s) sent back to the render worker; it cuts the film again when the last one is ready.`,
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
