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
 * Usage, from apps/web with .env.local sourced:
 *   pnpm tsx ../../scripts/admin/ingest-agent-film.ts <agent-film-id> [--authors "A, B"] [--source-note "..."]
 *
 * Re-running is safe: an item already ingested (same sha256 under the place)
 * is skipped.
 */
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { imageSizeOf } from '../../apps/web/lib/poi/image-size.js';

const PHOTO_BUCKET = 'listing-photos';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var ${name}. Source .env.local first.`);
  return v;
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
      'id, kind, status, storage_path, cf_video_id, duration_s, rights_confirmed_at, taken_at, lat, lng, in_community',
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
    let bytes: Buffer;
    if (video) {
      // The middle frame, at the canvas's height — the still that stands for
      // the video wherever a photo is read.
      const mid = Math.max(0.5, Number(m.duration_s) / 2).toFixed(1);
      const res = await fetch(
        `https://videodelivery.net/${m.cf_video_id}/thumbnails/thumbnail.jpg?time=${mid}s&height=1600`,
      );
      if (!res.ok) {
        console.warn(`  ! ${m.id}: no frame from video ${m.cf_video_id} (${res.status}), skipped`);
        skipped += 1;
        continue;
      }
      bytes = Buffer.from(await res.arrayBuffer());
    } else {
      const { data: blob, error: dErr } = await sb.storage
        .from('agent-uploads')
        .download(m.storage_path as string);
      if (dErr || !blob) throw new Error(`Download failed for ${m.storage_path}: ${dErr?.message}`);
      bytes = Buffer.from(await blob.arrayBuffer());
    }
    const contentHash = createHash('sha256').update(bytes).digest('hex');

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
        ...(video
          ? { footage: { cf_video_id: m.cf_video_id, duration_s: Number(m.duration_s) } }
          : {}),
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
