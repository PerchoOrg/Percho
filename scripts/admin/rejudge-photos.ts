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
 *   … --all --out /tmp/x.json   |   --all --from /tmp/x.json --apply
 *       every photo once, whatever shares it (owner 2026-12-19, 「做」): the
 *       rejected as above, all looked at; and the ones in use that the old
 *       class and people rules still act on (food, an interior, people, a dog,
 *       tagged before the PICTURE rule), a sample looked at. Apply: the
 *       rejected that came back are tagged again and returned to `pending`;
 *       the ones in use are all tagged again, and one the tagger now finds no
 *       picture is rejected as the filter would (not a person's approval, not
 *       an agent's upload); every city's automated rejections of a photo now
 *       judged usable are cleared.
 *
 * A photo back in `pending` is a candidate for every film and page that shares
 * its place. No film on show changes until it is planned and rendered again.
 * Runs as service role from scripts/admin/ (CLAUDE.md §3).
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { describesPeople, readCityPhotoPool } from '../../apps/web/lib/cities/photo-pool.js';
import { readCityVerdictRows } from '../../apps/web/lib/cities/photo-verdict-store.js';
import { PICTURE_RULE, judgedAsPicture } from '../../apps/web/lib/poi/picture-rule.js';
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
const ALL = process.argv.includes('--all');
const OUT = arg('--out');
const FROM = arg('--from');
const APPLY = process.argv.includes('--apply');
if (!(SLUG || CITY || ALL) || (APPLY ? !FROM : !OUT)) {
  throw new Error(
    'usage: --community|--city <slug> | --all, then --out <file> | --from <file> --apply',
  );
}

/** Rejections that were about the kind of picture, or the picture itself. */
const ABOUT_THE_PICTURE =
  /^(food, a business interior|a pet, a logo|tagger-unusable$|people up close|editorial:)/;
/** …and the "editorial:" ones that were about something else. */
const NOT_ABOUT_THE_PICTURE =
  /duplicate|the same (image|picture|photo)|another size|water ?mark|stamp|overlaid|words on|not (inside|the community|a \w+ amenity)|wrong (place|school)|another (place|school)|outdated|rebuilt|builder-site copy|homes\.com/i;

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

type LibraryPhoto = Judgeable & {
  status: string | null;
  reviewed_by: string | null;
  source: string | null;
  rejection_reason: string | null;
  ai_tags: { description?: string; primary_category?: string } | null;
  poi: { display_name: string; primary_type: string | null } | null;
};
interface Looked extends Rejudged {
  group: 'rejected' | 'in-use';
}

/** Every photo in the library with a file, paged past PostgREST's 1,000 rows. */
async function readLibrary(sb: Db): Promise<LibraryPhoto[]> {
  const out: LibraryPhoto[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('poi_photos')
      .select(
        'id, poi_id, status, reviewed_by, source, rejection_reason, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, enhanced_path, storage_path, attribution, poi:pois(display_name, primary_type)',
      )
      .not('storage_path', 'is', null)
      .order('id')
      .range(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as unknown as LibraryPhoto[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

const PET_WORD = /\b(dogs?|puppy|puppies|cats?)\b/i;
/** In use, and still judged by the old class and people rules somewhere. */
function stillUnderOldRules(p: LibraryPhoto): boolean {
  if (p.status === 'rejected' || p.source === 'agent_upload' || judgedAsPicture(p.ai_tags)) {
    return false;
  }
  const d = p.ai_tags?.description ?? '';
  return (
    ['food', 'interior'].includes(p.ai_tags?.primary_category ?? '') ||
    describesPeople(d) ||
    PET_WORD.test(d)
  );
}
/**
 * A rejection that cites the owner ("owner 2026-11-21: no clubhouse
 * interiors", "owner: no dog photos") was his word written down by a pass of
 * mine, not my own call: it stays until he says otherwise.
 */
const CITES_THE_OWNER = /\bowner\b/i;
const rejectedForItsKind = (p: LibraryPhoto) =>
  p.status === 'rejected' &&
  !p.reviewed_by &&
  !CITES_THE_OWNER.test(p.rejection_reason ?? '') &&
  ABOUT_THE_PICTURE.test(p.rejection_reason ?? '') &&
  !NOT_ABOUT_THE_PICTURE.test(p.rejection_reason ?? '');

/** Eight at a time, the tagger's pace (phase524); `each` is told how far it got. */
async function inBatches<T, R>(
  items: readonly T[],
  fn: (item: T) => Promise<R>,
  each?: (done: number, results: R[]) => void,
): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += 8) {
    out.push(...(await Promise.all(items.slice(i, i + 8).map(fn))));
    each?.(Math.min(i + 8, items.length), out);
  }
  return out;
}

async function allMode(sb: Db) {
  const library = await readLibrary(sb);
  const rejected = library.filter(rejectedForItsKind);
  const inUse = library.filter(stillUnderOldRules);

  if (APPLY) {
    const looked = JSON.parse(readFileSync(FROM as string, 'utf8')) as Looked[];
    const back = new Set(looked.filter((r) => r.group === 'rejected' && r.back).map((r) => r.id));
    const toTag = [...rejected.filter((p) => back.has(p.id)), ...inUse];
    let returned = 0;
    let refused = 0;
    let failed = 0;
    const usableNow: string[] = [];
    await inBatches(
      toTag,
      async (p) => {
        if (!(await tagPoiPhoto(p.id, { again: true })).ok) {
          failed += 1;
          return;
        }
        const { data: row } = await sb
          .from('poi_photos')
          .select(
            'id, status, reviewed_by, source, ai_tags, width_px, height_px, enhanced_status, enhanced_meta, storage_path, attribution',
          )
          .eq('id', p.id)
          .single();
        if (!row) return;
        const v = initialVerdict(row as Parameters<typeof initialVerdict>[0], { life: true });
        if (v.ok) usableNow.push(p.id);
        if (row.reviewed_by) return;
        if (row.status === 'rejected' && v.ok) {
          const { error } = await sb
            .from('poi_photos')
            .update({ status: 'pending', rejection_reason: null })
            .eq('id', p.id)
            .eq('status', 'rejected')
            .is('reviewed_by', null);
          if (error) throw error;
          returned += 1;
        } else if (row.status !== 'rejected' && !v.ok && v.reason === 'tagger-unusable') {
          const { error } = await sb
            .from('poi_photos')
            .update({ status: 'rejected', rejection_reason: v.reason })
            .eq('id', p.id)
            .neq('status', 'rejected')
            .is('reviewed_by', null);
          if (error) throw error;
          refused += 1;
        }
      },
      (done) => {
        if (done % 400 === 0) console.log(`  ${done}/${toTag.length}`);
      },
    );
    let cleared = 0;
    for (let i = 0; i < usableNow.length; i += 100) {
      const { data, error } = await sb
        .from('city_poi_photos')
        .update({ status: 'pending', rejection_reason: null })
        .in('poi_photo_id', usableNow.slice(i, i + 100))
        .eq('status', 'rejected')
        .is('reviewed_by', null)
        .or(
          'rejection_reason.eq.tagger-unusable,rejection_reason.like."food, a business interior%",rejection_reason.like."a pet, a logo%",rejection_reason.like."people up close%"',
        )
        .select('poi_photo_id');
      if (error) throw error;
      cleared += (data ?? []).length;
    }
    console.log(
      `tagged again ${toTag.length - failed} of ${toTag.length} (${failed} failed): ${returned} back to pending, ${refused} in use now refused as no picture, ${cleared} city rejections cleared`,
    );
    return;
  }

  // Every rejected one looked at; of those in use, a sample — every 20th — to
  // say what tagging them again will do.
  const sample = inUse.filter((_, i) => i % 20 === 0);
  console.log(
    `library ${library.length}: ${rejected.length} rejected for their kind, ${inUse.length} in use under the old rules (${sample.length} sampled)`,
  );
  const look = (group: Looked['group']) => (p: LibraryPhoto) =>
    lookAgain(sb, p, {
      name: p.poi?.display_name ?? '',
      type: p.poi?.primary_type ?? null,
      distance_m: null,
    }).then((r) =>
      r ? ({ ...r, group, was: p.rejection_reason ?? p.status ?? '' } as Looked) : null,
    );
  const save = (rows: Array<Looked | null>) =>
    writeFileSync(OUT as string, JSON.stringify(rows.filter((r): r is Looked => r !== null)));
  const first = await inBatches(rejected, look('rejected'), (done, rows) => {
    if (done % 400 === 0) {
      save(rows);
      console.log(`  rejected ${done}/${rejected.length}`);
    }
  });
  const second = await inBatches(sample, look('in-use'));
  const out = [...first, ...second].filter((r): r is Looked => r !== null);
  save(out);
  const r = out.filter((x) => x.group === 'rejected');
  const u = out.filter((x) => x.group === 'in-use');
  console.log(
    `rejected: ${r.filter((x) => x.back).length} would come back, ${r.filter((x) => !x.back).length} stay out; in use (sample): ${u.filter((x) => !x.back).length} of ${u.length} would now be refused → ${OUT}`,
  );
}

async function main() {
  const sb = connect();
  if (ALL) return allMode(sb);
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
