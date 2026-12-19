/**
 * A community's or a city's rejected photos, judged again as pictures
 * (phase1066).
 *
 * Owner 2026-12-19: the photos the old rules refused by kind — every plate,
 * every room of a business, every face — are to be judged again (「要」), one
 * community first. The files are all still in Storage, so this reads no
 * Google photo: the tagger looks at the stored file under its PICTURE rule
 * (`vision-tagger.ts`) and `initialVerdict` gives the verdict.
 *
 * Judged again: a photo rejected by a rule or by the tagger, or by an
 * "editorial:" pass of mine that was about the picture. Left alone: anything
 * a person rejected (`reviewed_by`), a single home, a duplicate, a wrong or
 * outdated place, a religious subject, Homes.com's mark.
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm tsx ../../scripts/admin/rejudge-photos.ts --community <slug> --out /tmp/x.json
 *       looks, writes nothing to the database; the verdicts go to the file
 *   pnpm tsx ../../scripts/admin/rejudge-photos.ts --community <slug> --from /tmp/x.json --apply
 *       tags the photos the file brought back and returns them to `pending`
 *   … --city <slug> --out /tmp/x.json   |   --city <slug> --from /tmp/x.json --apply
 *       a city: the photos its pool leaves out for the tagger, food or an
 *       interior, or people — and its own automated rejections (a city's
 *       verdicts live on `city_poi_photos`; the shared status binds it only for
 *       a legal reason). Apply tags them again and clears only those automated
 *       city rejections; a person's stands.
 *
 * A photo back in `pending` is a candidate for every film and page that shares
 * its place. No film on show changes until it is planned and rendered again.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { readCityPhotoPool } from '../../apps/web/lib/cities/photo-pool.js';
import { readCityVerdictRows } from '../../apps/web/lib/cities/photo-verdict-store.js';
import { PICTURE_RULE } from '../../apps/web/lib/poi/picture-rule.js';
import { initialVerdict } from '../../apps/web/lib/poi/tour-steps/shots.js';
import { callVision, tagPoiPhoto, userPromptForPoi } from '../../apps/web/lib/poi/vision-tagger.js';
import type { Database } from '../../apps/web/lib/supabase/database.types.js';
import { extractJsonObject } from '../../apps/web/lib/utils/extract-json.js';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');

const arg = (name: string) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined;
const SLUG = arg('--community');
const CITY = arg('--city');
const OUT = arg('--out');
const FROM = arg('--from');
const APPLY = process.argv.includes('--apply');
if (!(SLUG || CITY) || (APPLY ? !FROM : !OUT)) {
  throw new Error(
    'usage: --community|--city <slug> --out <file> | --community|--city <slug> --from <file> --apply',
  );
}

/** Rejections that were about the kind of picture, or the picture itself. */
const ABOUT_THE_PICTURE =
  /^(food, a business interior|a pet, a logo|tagger-unusable$|people up close|editorial:)/;
/** …and the "editorial:" ones that were about something else. */
const NOT_ABOUT_THE_PICTURE =
  /duplicate|the same (image|picture|photo)|another size|not (inside|the community|a \w+ amenity)|wrong (place|school)|another (place|school)|outdated|rebuilt|builder-site copy|homes\.com/i;

export interface Rejudged {
  id: string;
  poi_id: string;
  poi_name: string;
  distance_m: number | null;
  path: string;
  was: string;
  back: boolean;
  /** The tagger's reason, or the rule's, when it stays out. */
  why: string | null;
  description: string;
  score: number | null;
}

const connect = () =>
  createClient<Database>(url as string, key as string, { auth: { persistSession: false } });
type Db = ReturnType<typeof connect>;
type Judgeable = Record<string, unknown> & { id: string; poi_id: string };

/** One photo looked at again under the PICTURE rule; nothing is written. */
async function lookAgain(
  sb: Db,
  p: Judgeable,
  place: { name: string; type: string | null; distance_m: number | null },
): Promise<Rejudged | null> {
  const { data: blob } = await sb.storage.from('listing-photos').download(String(p.storage_path));
  if (!blob) return null;
  try {
    const raw = await callVision({
      imageBase64: Buffer.from(await blob.arrayBuffer()).toString('base64'),
      mediaType: 'image/jpeg',
      userPrompt: userPromptForPoi({
        name: place.name || 'unknown',
        primary_type: place.type,
        intent_bucket: null,
      }),
    });
    const j = JSON.parse(extractJsonObject(raw) ?? '{}') as Record<string, unknown>;
    const v = initialVerdict(
      {
        ...(p as Parameters<typeof initialVerdict>[0]),
        ai_tags: { ...j, usable: j.usable !== false, picture_rule: PICTURE_RULE },
      },
      { life: true },
    );
    return {
      id: p.id,
      poi_id: p.poi_id,
      poi_name: place.name,
      distance_m: place.distance_m,
      path: String(p.enhanced_path ?? p.storage_path),
      was: String(p.rejection_reason ?? ''),
      back: v.ok,
      why: v.ok ? null : v.reason === 'tagger-unusable' ? String(j.reason ?? v.reason) : v.reason,
      description: String(j.description ?? ''),
      score: typeof j.score === 'number' ? j.score : null,
    };
  } catch (err) {
    console.warn(`[rejudge] ${p.id}: ${err instanceof Error ? err.message : err}`);
    return null;
  }
}

/** Why a city's pool leaves a photo out that the PICTURE rule may judge again. */
const CITY_OUT_FOR_KIND = new Set([
  'the tagger found it unusable',
  'food, an interior or a close-up — not a place',
  'people in the picture',
]);

async function cityMode(sb: Db) {
  const { data: city } = await sb
    .from('cities')
    .select('id, name')
    .eq('slug', CITY as string)
    .single();
  if (!city) throw new Error(`no city ${CITY}`);
  const c = city as { id: string; name: string };

  if (APPLY) {
    const rows = (JSON.parse(readFileSync(FROM as string, 'utf8')) as Rejudged[]).filter(
      (r) => r.back,
    );
    let tagged = 0;
    for (let i = 0; i < rows.length; i += 8) {
      await Promise.all(
        rows.slice(i, i + 8).map(async (r) => {
          if ((await tagPoiPhoto(r.id, { again: true })).ok) tagged += 1;
        }),
      );
    }
    // The city's own automated rejections of them, cleared; a person's stands.
    const { data: cleared, error } = await sb
      .from('city_poi_photos')
      .update({ status: 'pending', rejection_reason: null })
      .eq('city_id', c.id)
      .in(
        'poi_photo_id',
        rows.map((r) => r.id),
      )
      .eq('status', 'rejected')
      .is('reviewed_by', null)
      .select('poi_photo_id');
    if (error) throw error;
    console.log(
      `${c.name}: ${tagged} of ${rows.length} tagged again, ${(cleared ?? []).length} city rejections cleared`,
    );
    return;
  }

  const pool = await readCityPhotoPool(sb as never, c.id, c.name);
  const verdicts = await readCityVerdictRows(sb as never, c.id);
  const candidates = pool.filter((p) => {
    if (p.usable) return false;
    const v = verdicts.get(p.id);
    if (v?.status === 'rejected') {
      return (
        !v.reviewed_by &&
        ABOUT_THE_PICTURE.test(v.rejection_reason ?? '') &&
        !NOT_ABOUT_THE_PICTURE.test(v.rejection_reason ?? '')
      );
    }
    return CITY_OUT_FOR_KIND.has(p.why ?? '');
  });
  const rows: Judgeable[] = [];
  for (let i = 0; i < candidates.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select(
        'id, poi_id, source, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, enhanced_path, storage_path, attribution',
      )
      .in(
        'id',
        candidates.slice(i, i + 100).map((p) => p.id),
      )
      .not('storage_path', 'is', null);
    if (error) throw error;
    rows.push(...((data ?? []) as Judgeable[]));
  }
  const byId = new Map(candidates.map((p) => [p.id, p]));
  console.log(`${c.name}: ${pool.length} photos, ${rows.length} to look at again`);
  const out: Rejudged[] = [];
  for (let i = 0; i < rows.length; i += 8) {
    const looked = await Promise.all(
      rows.slice(i, i + 8).map((r) => {
        const p = byId.get(r.id);
        const was = verdicts.get(r.id)?.rejection_reason ?? p?.why ?? '';
        return lookAgain(
          sb,
          { ...r, rejection_reason: was },
          { name: p?.place ?? '', type: p?.placeType ?? null, distance_m: null },
        );
      }),
    );
    for (const r of looked) if (r) out.push(r);
  }
  writeFileSync(OUT as string, JSON.stringify(out));
  console.log(
    `looked at ${out.length}: ${out.filter((r) => r.back).length} would come back, ${out.filter((r) => !r.back).length} stay out → ${OUT}`,
  );
}

async function main() {
  const sb = connect();
  if (CITY) return cityMode(sb);
  const { data: community } = await sb
    .from('communities')
    .select('id, name')
    .eq('slug', SLUG as string)
    .single();
  if (!community) throw new Error(`no community ${SLUG}`);

  if (APPLY) {
    const rows = (JSON.parse(readFileSync(FROM as string, 'utf8')) as Rejudged[]).filter(
      (r) => r.back,
    );
    let back = 0;
    let stayed = 0;
    for (let i = 0; i < rows.length; i += 8) {
      await Promise.all(
        rows.slice(i, i + 8).map(async (r) => {
          const tagged = await tagPoiPhoto(r.id, { again: true });
          const { data: row } = await sb
            .from('poi_photos')
            .select(
              'id, status, reviewed_by, source, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, storage_path, attribution',
            )
            .eq('id', r.id)
            .single();
          // Only a photo still rejected, and not by a person since the look.
          if (!tagged.ok || !row || row.status !== 'rejected' || row.reviewed_by) {
            stayed += 1;
            return;
          }
          const v = initialVerdict(row as Parameters<typeof initialVerdict>[0], { life: true });
          if (!v.ok) {
            stayed += 1;
            await sb.from('poi_photos').update({ rejection_reason: v.reason }).eq('id', r.id);
            return;
          }
          const { error } = await sb
            .from('poi_photos')
            .update({ status: 'pending', rejection_reason: null })
            .eq('id', r.id)
            .eq('status', 'rejected')
            .is('reviewed_by', null);
          if (error) throw error;
          back += 1;
        }),
      );
    }
    console.log(
      `${community.name}: ${back} back to pending, ${stayed} stayed (the second look disagreed, or a person ruled since)`,
    );
    return;
  }

  const { data: links } = await sb
    .from('community_pois')
    .select('poi_id, distance_m, poi:pois(display_name, primary_type)')
    .eq('community_id', community.id)
    .neq('status', 'rejected');
  const pois = new Map(
    (
      (links ?? []) as unknown as Array<{
        poi_id: string;
        distance_m: number | null;
        poi: { display_name: string; primary_type: string | null } | null;
      }>
    ).map((l) => [l.poi_id, l]),
  );
  const ids = [...pois.keys()];
  const photos: Array<Record<string, unknown> & { id: string; poi_id: string }> = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select(
        'id, poi_id, source, rejection_reason, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, enhanced_path, storage_path, attribution',
      )
      .in('poi_id', ids.slice(i, i + 100))
      .eq('status', 'rejected')
      .is('reviewed_by', null)
      .not('storage_path', 'is', null)
      .limit(1000);
    if (error) throw error;
    photos.push(...((data ?? []) as typeof photos));
  }
  const again = photos.filter((p) => {
    const reason = String(p.rejection_reason ?? '');
    return ABOUT_THE_PICTURE.test(reason) && !NOT_ABOUT_THE_PICTURE.test(reason);
  });
  console.log(
    `${community.name}: ${photos.length} rejected by rule in ${ids.length} places, ${again.length} to look at again`,
  );

  const out: Rejudged[] = [];
  const look = (p: (typeof again)[number]) => {
    const poi = pois.get(p.poi_id);
    return lookAgain(sb, p, {
      name: poi?.poi?.display_name ?? '',
      type: poi?.poi?.primary_type ?? null,
      distance_m: poi?.distance_m ?? null,
    });
  };
  for (let i = 0; i < again.length; i += 8) {
    for (const r of await Promise.all(again.slice(i, i + 8).map(look))) if (r) out.push(r);
  }
  writeFileSync(OUT as string, JSON.stringify(out));
  console.log(
    `looked at ${out.length}: ${out.filter((r) => r.back).length} would come back, ${out.filter((r) => !r.back).length} stay out → ${OUT}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
