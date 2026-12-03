/**
 * Bring an agent's Neighborhood Spotlight material into the film pipeline
 * (phase435) — the operator's first step after an agent asks for a film.
 *
 * The same shape `ingest-community-photos.ts` gives a community's own photos:
 * one place per Spotlight ("<Community>", synthetic place id
 * `percho:agent-film:<filmId>`), linked to the community as its amenities,
 * each photo copied from the private `agent-uploads` bucket into the photo
 * bucket as a `poi_photos` row with source `agent_upload`, `pending`, queued
 * for the render worker's enhance pass. Tag & Filter then judges them like
 * every other photo. `agent_film_media.poi_photo_id` records where each went.
 *
 * Credits: the agent is the photos' author (`attribution.authorAttributions`),
 * which is what the film's credit line reads. `--authors "A, B"` names other
 * authors instead, for material the agent did not take themself.
 *
 * A video comes in the same way (phase457): its middle frame, from Stream's
 * thumbnail service, is the row's image — what Tag & Filter and the
 * narration read — and `poi_photos.footage` names the video. The plan gives
 * such a shot the `footage` engine and the render worker cuts it from the
 * video itself (`scripts/render-worker/footage.py`).
 *
 * Since phase655 the frame is the one that reads the community's name — the
 * sign by the gate — when one does (`lib/poi/name-sign.ts`), and
 * `footage.name_at_s` says when; such a video opens the film. Otherwise the
 * middle frame. `--restill` does this for videos ingested before, and sends
 * them back through tagging.
 *
 * Usage, from apps/web with .env.local sourced:
 *   pnpm tsx ../../scripts/admin/ingest-agent-film.ts <agent-film-id> [--authors "A, B"] [--source-note "..."] [--restill]
 *
 * Re-running is safe: an item already ingested (same sha256 under the place,
 * or a video already linked to its row) is skipped.
 */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { imageSizeOf } from '../../apps/web/lib/poi/image-size.js';
import { findNameSignFrame, nameSignFrameTimes } from '../../apps/web/lib/poi/name-sign.js';

const PHOTO_BUCKET = 'listing-photos';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}. Source .env.local first.`);
  return v;
}

/** One frame of a Stream video, or null. */
async function frameAt(videoId: string, timeS: number, height: number): Promise<Buffer | null> {
  const res = await fetch(
    `https://videodelivery.net/${videoId}/thumbnails/thumbnail.jpg?time=${timeS.toFixed(1)}s&height=${height}`,
  );
  return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
}

/**
 * The still for a video: the frame that reads the community's name, when one
 * does, else the middle frame — and when the name was seen, the second.
 */
async function videoStill(
  videoId: string,
  durationS: number,
  communityName: string,
): Promise<{ bytes: Buffer; nameAtS: number | null } | null> {
  const times = nameSignFrameTimes(durationS);
  const small = await Promise.all(times.map((t) => frameAt(videoId, t, 480)));
  const seen = times.flatMap((t, i) => (small[i] ? [{ t, bytes: small[i] }] : []));
  const hit = await findNameSignFrame(
    seen.map((s) => s.bytes),
    communityName,
  );
  const nameAtS = hit === null ? null : (seen[hit]?.t ?? null);
  const bytes = await frameAt(videoId, nameAtS ?? Math.max(0.5, durationS / 2), 1600);
  return bytes ? { bytes, nameAtS } : null;
}

function flag(argv: string[], name: string): string | undefined {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  const filmId = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
  if (!filmId) {
    console.error(
      'Usage: ingest-agent-film.ts <agent-film-id> [--authors "A, B"] [--source-note "..."]',
    );
    process.exit(1);
  }
  const authorsFlag = flag(argv, 'authors');
  const sourceNote = flag(argv, 'source-note');
  const restill = argv.includes('--restill');

  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  );

  const { data: film, error: fErr } = await sb
    .from('agent_films')
    .select('id, status, agent_id, community_id, agents(name), communities(id, name, city, state)')
    .eq('id', filmId)
    .single();
  if (fErr || !film) throw new Error(`No Spotlight ${filmId}: ${fErr?.message}`);
  const community = film.communities as unknown as {
    id: string;
    name: string;
    city: string | null;
    state: string;
  };
  const agentName = (film.agents as unknown as { name: string } | null)?.name ?? 'Agent';
  console.log(
    `Spotlight ${filmId.slice(0, 8)} — ${community.name}, by ${agentName} (${film.status})`,
  );

  const authors = (authorsFlag ? authorsFlag.split(',') : [agentName])
    .map((s) => s.trim())
    .filter(Boolean)
    .map((displayName) => ({ displayName }));

  const placeId = `percho:agent-film:${film.id}`;
  const { data: poi, error: poiErr } = await sb
    .from('pois')
    .upsert(
      {
        google_place_id: placeId,
        display_name: community.name,
        formatted_address: [community.city, community.state].filter(Boolean).join(', '),
        primary_type: 'community_amenity',
        types: ['community_amenity'],
      },
      { onConflict: 'google_place_id' },
    )
    .select('id')
    .single();
  if (poiErr || !poi) throw new Error(`Place upsert failed: ${poiErr?.message}`);

  const { error: linkErr } = await sb.from('community_pois').upsert(
    {
      community_id: community.id,
      poi_id: poi.id,
      intent_bucket: 'amenities',
      // The place is in the film; each photo still passes Tag & Filter.
      status: 'approved',
      distance_m: 0,
    },
    { onConflict: 'community_id,poi_id' },
  );
  if (linkErr) throw new Error(`community_pois link failed: ${linkErr.message}`);

  const { data: media, error: mErr } = await sb
    .from('agent_film_media')
    .select(
      'id, kind, status, storage_path, cf_video_id, duration_s, rights_confirmed_at, taken_at, lat, lng, in_community, poi_photo_id',
    )
    .eq('film_id', film.id)
    .in('status', ['uploaded', 'ready'])
    .order('created_at');
  if (mErr) throw new Error(mErr.message);

  let added = 0;
  let skipped = 0;
  for (const m of media ?? []) {
    const video = m.kind === 'video' && m.cf_video_id && m.duration_s;
    if (!video && (m.kind !== 'photo' || !m.storage_path)) {
      skipped += 1;
      continue;
    }
    // A video's still can change (phase655), so its hash no longer finds it;
    // the link from its media row does.
    if (video && m.poi_photo_id && !restill) {
      skipped += 1;
      continue;
    }
    let bytes: Buffer;
    let nameAtS: number | null = null;
    if (video) {
      // At the canvas's height — the still that stands for the video wherever
      // a photo is read.
      const still = await videoStill(
        m.cf_video_id as string,
        Number(m.duration_s),
        community.name,
      );
      if (!still) {
        console.warn(`  ! ${m.id}: no frame from video ${m.cf_video_id}, skipped`);
        skipped += 1;
        continue;
      }
      bytes = still.bytes;
      nameAtS = still.nameAtS;
      console.log(
        nameAtS === null
          ? `  video ${m.id.slice(0, 8)}: no name sign seen — middle frame`
          : `  video ${m.id.slice(0, 8)}: the community's name at ${nameAtS}s — that frame, and it opens the film`,
      );
    } else {
      const { data: blob, error: dErr } = await sb.storage
        .from('agent-uploads')
        .download(m.storage_path as string);
      if (dErr || !blob) throw new Error(`Download failed for ${m.storage_path}: ${dErr?.message}`);
      bytes = Buffer.from(await blob.arrayBuffer());
    }
    const contentHash = createHash('sha256').update(bytes).digest('hex');
    const footage = video
      ? {
          cf_video_id: m.cf_video_id,
          duration_s: Number(m.duration_s),
          ...(nameAtS !== null ? { name_at_s: nameAtS } : {}),
        }
      : null;

    if (video && m.poi_photo_id) {
      // --restill: the row keeps its id (it may be in a cut); the still, its
      // size and `footage` change, and tags, the curator's notes and the
      // enhanced copy are cleared so the next tour run makes them from the new
      // frame. The old still is the pipeline's own file and stays where it is.
      const size = imageSizeOf(bytes);
      if (!size) {
        console.warn(`  ! ${m.id}: unreadable frame, skipped`);
        continue;
      }
      const path = `poi/${poi.id}/${contentHash.slice(0, 32)}.jpg`;
      const { error: upErr } = await sb.storage
        .from(PHOTO_BUCKET)
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
      if (upErr) throw new Error(`Upload failed for ${m.id}: ${upErr.message}`);
      const { error: rsErr } = await sb
        .from('poi_photos')
        .update({
          storage_path: path,
          content_hash: contentHash,
          width_px: size.width,
          height_px: size.height,
          bytes: bytes.length,
          footage,
          ai_tags: null,
          ai_score: null,
          tagged_at: null,
          curator_tags: null,
          curator_version: null,
          enhanced_status: 'queued',
          enhanced_path: null,
          enhanced_meta: null,
        })
        .eq('id', m.poi_photo_id);
      if (rsErr) throw new Error(`Restill failed for ${m.id}: ${rsErr.message}`);
      added += 1;
      continue;
    }

    const { data: existing } = await sb
      .from('poi_photos')
      .select('id')
      .eq('poi_id', poi.id)
      .eq('content_hash', contentHash)
      .maybeSingle();
    if (existing) {
      await sb.from('agent_film_media').update({ poi_photo_id: existing.id }).eq('id', m.id);
      skipped += 1;
      continue;
    }

    const size = imageSizeOf(bytes);
    if (!size) {
      console.warn(`  ! ${m.id}: unreadable image, skipped`);
      continue;
    }
    const ext = video
      ? '.jpg'
      : (m.storage_path as string).slice((m.storage_path as string).lastIndexOf('.')) || '.jpg';
    const storagePath = `poi/${poi.id}/${contentHash.slice(0, 32)}${ext}`;
    const { error: upErr } = await sb.storage.from(PHOTO_BUCKET).upload(storagePath, bytes, {
      contentType: ext === '.png' ? 'image/png' : 'image/jpeg',
      upsert: true,
    });
    if (upErr) throw new Error(`Upload failed for ${m.id}: ${upErr.message}`);

    const { data: row, error: rowErr } = await sb
      .from('poi_photos')
      .insert({
        poi_id: poi.id,
        source: 'agent_upload',
        storage_path: storagePath,
        content_hash: contentHash,
        width_px: size.width,
        height_px: size.height,
        bytes: bytes.length,
        attribution: {
          authorAttributions: authors,
          agent_id: film.agent_id,
          agent_film_id: film.id,
          agent_film_media_id: m.id,
          rights_confirmed_at: m.rights_confirmed_at,
          taken_at: m.taken_at,
          location: m.lat !== null ? { lat: m.lat, lng: m.lng } : null,
          in_community: m.in_community,
          ...(sourceNote ? { source_note: sourceNote } : {}),
        },
        status: 'pending',
        enhanced_status: 'queued',
        ...(footage ? { footage } : {}),
      })
      .select('id')
      .single();
    if (rowErr || !row) throw new Error(`poi_photos insert failed for ${m.id}: ${rowErr?.message}`);
    await sb.from('agent_film_media').update({ poi_photo_id: row.id }).eq('id', m.id);
    added += 1;
  }

  console.log(
    `  ${community.name}: ${added} item(s) added, ${skipped} skipped (already in, or unreadable)`,
  );
  console.log('Queued for enhancement; then run the tour with --steps tag (and the rest).');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
