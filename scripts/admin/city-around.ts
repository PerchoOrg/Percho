/**
 * The places for the page after a CITY's film (phase714) — a city's version
 * of the community pipeline's `around` step (`tour-steps/around.ts`).
 *
 * Owner 2026-12-06: 「highlights应该是在城市范围」. A city's page lists the places
 * inside its limits, so this (1) stores the limits, (2) links the places the
 * library already holds inside them to the city, and (3) writes one sentence
 * for each listed place that has none, kept on the place.
 *
 * Then (4) the places the city is KNOWN for (phase726), as its research names
 * them — or, for a city researched before research was asked, one call that
 * asks only that. A name the library does not picture is looked up once and
 * given two photos: about four cents a place, at most twenty-five.
 *
 * A sentence is written from what the city's own research and film said of the
 * place (`lib/cities/said.ts`); of a park or a thing to do they say nothing of,
 * from what its photographs show (phase1538).
 *
 * Steps 1–3 search for nothing: every place is one a community's or the city's own
 * run already stored (`pois`), with a photo — and so already chosen once. No
 * rating bar on top of that: inside a city's limits the library holds a few
 * dozen places, and the Kroger and the Lowe's are among the answers a buyer
 * wants (owner 2026-12-06: 「用户问会问 这附近没有home depot吗？」). One model call per sixty places
 * without a note — a few cents; no Google call at all.
 *
 * The limits are not fetched here. Get them once and hand the file over:
 *   curl -s 'https://nominatim.openstreetmap.org/search?city=Suwanee&state=Georgia&country=USA&format=json&polygon_geojson=1&limit=1' \
 *     -A 'percho/1.0 (+https://www.percho.co)' > /tmp/suwanee.json
 *
 * Runs with the service role. CLAUDE.md §3 permits that here: this file lives
 * in scripts/admin/ and is invoked by hand.
 *
 * Usage, from apps/web (source .env.local first):
 *   pnpm city:around suwanee-ga --limits /tmp/suwanee.json   # store the limits, then link + notes
 *   pnpm city:around suwanee-ga                              # link + notes on the stored limits
 *   pnpm city:around suwanee-ga --dry                        # say what it would do
 *   pnpm city:around suwanee-ga --notes                      # link + notes only: no known
 *                                                            # places looked up (phase964,
 *                                                            # what `film:review live` runs)
 *   pnpm city:around buford-ga --fill                        # a thin page: ask again for the kinds
 *                                                            # that show fewer than four places
 *   pnpm city:around seattle-wa --again                      # sentences only, asked again for the
 *                                                            # places on the page that have an
 *                                                            # empty one (phase1538)
 *   pnpm city:around seattle-wa --again --try                # print them, write none
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { buildCityKnownPrompt } from '../../apps/web/lib/ai/community-tour-prompt.js';
import { askWords } from '../../apps/web/lib/ai/words.js';
import { type KnownPlace, parseKnownPlaces } from '../../apps/web/lib/cities/known.js';
import { insideLimits, limitsRing } from '../../apps/web/lib/cities/region.js';
import { type CityRunSaid, saidOfPlaces } from '../../apps/web/lib/cities/said.js';
import { aroundKind, fetchCityAround } from '../../apps/web/lib/communities/around.js';
import { gradesLine, schoolOnList } from '../../apps/web/lib/communities/school-note.js';
import { haversineMeters } from '../../apps/web/lib/geo/distance.js';
import { bucketFromPlace } from '../../apps/web/lib/poi/community-tour.js';
import { CITY_SCOPE } from '../../apps/web/lib/poi/entity-scope.js';
import { findPlaces } from '../../apps/web/lib/poi/find-places.js';
import type { PlaceResult } from '../../apps/web/lib/poi/google-places.js';
import { knownLines, writePlaceLines } from '../../apps/web/lib/poi/place-lines.js';
import { fetchPhotosForPoi } from '../../apps/web/lib/poi/poi-actions-core.js';
import { isReligiousPlace } from '../../apps/web/lib/poi/religious-content.js';
import { nameKey } from '../../apps/web/lib/poi/stored-places.js';
import { tagPoiPhoto } from '../../apps/web/lib/poi/vision-tagger.js';
import { readAllPages } from '../../apps/web/lib/supabase/paginate.js';
import { translateLines } from './translate-new.js';

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing ${name}. Source .env.local first.`);
  return v;
}

/** Nominatim's answer (a list, the city first) or a bare GeoJSON geometry. */
function readLimits(file: string): unknown {
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
  const first = Array.isArray(parsed) ? parsed[0] : parsed;
  const geometry = (first as { geojson?: unknown } | null)?.geojson ?? first;
  const type = (geometry as { type?: unknown } | null)?.type;
  if (type !== 'Polygon' && type !== 'MultiPolygon') {
    throw new Error(`${file} holds no Polygon or MultiPolygon (found ${String(type)})`);
  }
  return geometry;
}

async function main() {
  const argv = process.argv.slice(2);
  const limitsAt = argv.indexOf('--limits');
  const limitsFile = limitsAt >= 0 ? argv[limitsAt + 1] : undefined;
  const dry = argv.includes('--dry');
  const fill = argv.includes('--fill');
  const again = argv.includes('--again');
  const tryOnly = again && argv.includes('--try');
  const notesOnly = again || argv.includes('--notes');
  const slug = argv.find((a, i) => !a.startsWith('--') && (limitsAt < 0 || i !== limitsAt + 1));
  if (!slug || (limitsAt >= 0 && !limitsFile)) {
    console.error(
      'Usage: pnpm city:around <city-slug> [--limits <geojson-file>] [--fill] [--notes] [--again [--try]] [--dry]',
    );
    process.exit(1);
  }
  const sb = createClient(
    requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
    requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false } },
  );
  const { data: city, error } = await sb
    .from('cities')
    .select('id, name, state, lat, lng, boundary')
    .eq('slug', slug)
    .maybeSingle();
  if (error || !city) throw new Error(`No city "${slug}": ${error?.message ?? 'not found'}`);
  if (city.lat == null || city.lng == null) throw new Error(`${city.name} has no point`);
  const centre = { lat: city.lat as number, lng: city.lng as number };

  let boundary: unknown = city.boundary;
  if (limitsFile) {
    boundary = readLimits(limitsFile);
    if (insideLimits(boundary, centre) !== true) {
      throw new Error(`${limitsFile}: ${city.name}'s own point is not inside these limits`);
    }
    if (!dry) {
      const { error: wErr } = await sb.from('cities').update({ boundary }).eq('id', city.id);
      if (wErr) throw new Error(`limits not stored: ${wErr.message}`);
    }
    console.log(`limits … ${dry ? 'would store' : 'stored'} for ${city.name}`);
  }
  if (insideLimits(boundary, centre) === null) {
    throw new Error(`${city.name} has no limits stored — pass --limits <geojson-file>`);
  }

  // Everything the library holds as far out as the limits reach; the limits
  // do the trimming.
  const reach =
    Math.max(...(limitsRing(boundary, 2000) ?? []).map((p) => haversineMeters(centre, p))) + 300;
  // A read stops at a thousand rows (Johns Creek's reach holds more), so the
  // library is read a page at a time, in a fixed order.
  type Near = { id: string; raw_place: PlaceResult | null; note: string | null };
  const near: Near[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: page, error: nErr } = await sb
      .rpc('pois_near', { p_lat: centre.lat, p_lng: centre.lng, p_radius_m: reach })
      .order('id')
      .range(from, from + 999);
    if (nErr) throw new Error(`library read failed: ${nErr.message}`);
    near.push(...((page ?? []) as Near[]));
    if ((page ?? []).length < 1000) break;
  }
  const { data: links } = await sb
    .from('city_pois')
    .select('poi_id, status')
    .eq('city_id', city.id);
  const linked = new Map((links ?? []).map((l) => [l.poi_id as string, l.status as string]));
  const { data: film } = await sb
    .from('city_tour_assemblies')
    .select('ordered_clips')
    .eq('city_id', city.id)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const inFilm = new Set(
    ((film?.ordered_clips ?? []) as Array<{ poi_id?: string }>).flatMap((c) =>
      c.poi_id ? [c.poi_id] : [],
    ),
  );

  type Row = Near;
  const inside = near.filter(
    (r) =>
      r.raw_place?.location &&
      insideLimits(boundary, {
        lat: r.raw_place.location.latitude,
        lng: r.raw_place.location.longitude,
      }) === true,
  );
  const pictured = new Set<string>();
  for (let i = 0; i < inside.length; i += 50) {
    const { data: photos } = await sb
      .from('poi_photos')
      .select('poi_id')
      .in(
        'poi_id',
        inside.slice(i, i + 50).map((r) => r.id),
      );
    for (const ph of photos ?? []) pictured.add(ph.poi_id as string);
  }

  const distance = (p: PlaceResult) =>
    Math.round(
      haversineMeters(centre, {
        lat: p.location?.latitude ?? centre.lat,
        lng: p.location?.longitude ?? centre.lng,
      }),
    );
  let added = 0;
  for (const r of inside) {
    const p = r.raw_place as PlaceResult;
    if (linked.has(r.id) || !pictured.has(r.id)) continue;
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue;
    const bucket = bucketFromPlace(p);
    if (!aroundKind(p.primaryType ?? null, p.types ?? [], bucket, p.displayName?.text ?? '')) {
      continue;
    }
    if (!dry && !again) {
      const { error: lErr } = await sb.from('city_pois').insert({
        city_id: city.id,
        poi_id: r.id,
        intent_bucket: bucket,
        status: 'candidate',
        distance_m: distance(p),
      });
      if (lErr) {
        console.warn(`  not linked: ${p.displayName?.text} — ${lErr.message}`);
        continue;
      }
    }
    linked.set(r.id, 'candidate');
    added += 1;
  }
  console.log(
    `places … ${inside.length} in the library inside the limits, ${pictured.size} with a photo, ${added} ${dry || again ? 'would be' : ''} linked now`,
  );

  // The places the city is known for. A name the library already pictures is
  // just linked; any other is looked up once, by name, inside the limits.
  const known = dry || notesOnly ? [] : await knownPlaces(sb, city, fill ? slug : null);
  const gained: string[] = [];
  /** Not in `near`, which was read before they were added: their sentences are owed too. */
  const fresh: Near[] = [];
  /** What research said of each: what its sentence is written from. */
  const says = new Map<string, string>();
  for (const k of known) {
    const key = nameKey(k.name);
    // The library's name for it may be longer or shorter than the model's
    // ("Suwanee Town Center Park" for "Town Center Park"): one holding the
    // other is the same place, inside one city.
    const sameName = (r: Row) => {
      const have = nameKey(r.raw_place?.displayName?.text ?? '');
      return (
        have === key ||
        (key.length >= 6 && have.length >= 6 && (have.includes(key) || key.includes(have)))
      );
    };
    const stored = inside.find((r) => pictured.has(r.id) && sameName(r));
    let poiId = stored?.id ?? null;
    let place = stored?.raw_place ?? null;
    if (!poiId) {
      try {
        place =
          (
            await findPlaces(sb, `${k.name}, ${city.name}, ${city.state ?? 'GA'}`, {
              center: centre,
              radiusMeters: reach,
            })
          )[0] ?? null;
      } catch (err) {
        console.warn(`  not found: ${k.name} — ${(err as Error).message}`);
        continue;
      }
      const at = place?.location;
      if (!place?.id || !at || !place.photos?.length) continue;
      if (insideLimits(boundary, { lat: at.latitude, lng: at.longitude }) !== true) continue;
      if (place.businessStatus && place.businessStatus !== 'OPERATIONAL') continue;
      if (
        isReligiousPlace({
          name: place.displayName?.text ?? k.name,
          primaryType: place.primaryType ?? null,
          types: place.types ?? null,
        })
      ) {
        continue;
      }
      const { data: poi, error: pErr } = await sb
        .from('pois')
        .upsert(
          {
            google_place_id: place.id,
            display_name: place.displayName?.text || k.name,
            formatted_address: place.formattedAddress ?? null,
            primary_type: place.primaryType ?? null,
            types: place.types ?? null,
            rating: place.rating ?? null,
            user_ratings_total: place.userRatingCount ?? null,
            raw_place: place,
            location: `(${at.longitude},${at.latitude})`,
            refreshed_at: new Date().toISOString(),
          },
          { onConflict: 'google_place_id' },
        )
        .select('id, note')
        .single();
      if (pErr || !poi) continue;
      poiId = poi.id as string;
      fresh.push({ id: poiId, raw_place: place, note: poi.note });
    }
    if (!place) continue;
    if (!linked.has(poiId)) {
      const { error: lErr } = await sb.from('city_pois').insert({
        city_id: city.id,
        poi_id: poiId,
        intent_bucket: bucketFromPlace(place),
        status: 'candidate',
        distance_m: distance(place),
      });
      if (lErr) continue;
      linked.set(poiId, 'candidate');
    }
    // Looked up and found to be a place the library pictures already.
    const pictured_ =
      stored ?? inside.find((r) => pictured.has(r.id) && r.raw_place?.id === place?.id);
    if (!pictured_) {
      await fetchPhotosForPoi(CITY_SCOPE, city.id as string, poiId, { max: 2, actor: 'service' });
      const { data: untagged } = await sb
        .from('poi_photos')
        .select('id')
        .eq('poi_id', poiId)
        .is('tagged_at', null);
      for (const ph of untagged ?? []) await tagPoiPhoto(ph.id as string);
      gained.push(place.displayName?.text ?? k.name);
    }
    if (k.highlight) says.set(poiId, k.highlight);
  }
  console.log(
    `known … ${dry || notesOnly ? `not asked (${dry ? 'dry' : '--notes'})` : `${known.length} named, ${gained.length} new to the library${gained.length ? `: ${gained.join(', ')}` : ''}`}`,
  );

  // A linked place's photos that were never tagged (phase1021). The page lists
  // only tagged photos, so a place whose tag call failed — Dacula's run hit
  // Gemini's empty credit on 2026-12-12 and five restaurants stayed off its
  // page — is invisible, and the loop above skips it next time because it
  // already has photos. Every run tags what is still untagged.
  if (!dry && !again) {
    const { data: nowLinked } = await sb
      .from('city_pois')
      .select('poi_id')
      .eq('city_id', city.id)
      .neq('status', 'rejected');
    const ids = (nowLinked ?? []).map((l: { poi_id: string }) => l.poi_id);
    let tagged = 0;
    let failed = 0;
    for (let i = 0; i < ids.length; i += 50) {
      const { data: untagged } = await sb
        .from('poi_photos')
        .select('id')
        .in('poi_id', ids.slice(i, i + 50))
        .neq('status', 'rejected')
        .is('tagged_at', null);
      for (const ph of untagged ?? []) {
        const r = await tagPoiPhoto(ph.id as string);
        if (r.ok) tagged += 1;
        else failed += 1;
      }
    }
    console.log(`tag … ${tagged} untagged photo(s) tagged${failed ? `, ${failed} FAILED` : ''}`);
    if (failed) process.exitCode = 1;
  }

  // One sentence for every place the page may list that has none: the linked
  // ones inside the limits, and the film's own wherever they are.
  const byId = new Map([...fresh, ...near].map((r) => [r.id, r]));
  const farFilm = [...inFilm].filter((id) => !byId.has(id));
  if (farFilm.length > 0) {
    const { data: rows } = await sb.from('pois').select('id, raw_place, note').in('id', farFilm);
    for (const r of (rows ?? []) as Row[]) byId.set(r.id, r);
  }
  const ours = [...new Set([...inside, ...fresh].map((r) => r.id).concat([...inFilm]))]
    .map((id) => byId.get(id))
    .filter(
      (r): r is Row =>
        !!r?.raw_place &&
        (inFilm.has(r.id) || linked.get(r.id) === 'candidate' || linked.get(r.id) === 'approved'),
    );
  const page = dry ? null : await fetchCityAround(slug);
  const onPage = new Set([
    ...(page?.kinds ?? []).flatMap((k) => k.places.map((p) => p.id)),
    ...inFilm,
  ]);
  const unsaid = ours.filter((r) =>
    again ? !r.note && onPage.has(r.id) && !SAYS_ITSELF.test(typeOf(r.raw_place)) : r.note === null,
  );
  const kindOf = (p: PlaceResult) =>
    aroundKind(p.primaryType ?? null, p.types ?? [], bucketFromPlace(p), p.displayName?.text ?? '');
  const isSchool = (p: PlaceResult) => kindOf(p) === 'schools';
  const schools = unsaid.filter((r) => r.note === null && isSchool(r.raw_place as PlaceResult));
  const said = dry
    ? new Map<string, string[]>()
    : saidOfPlaces(
        await runsSaid(sb, city.id as string),
        ours.map((r) => ({
          id: r.id,
          name: r.raw_place?.displayName?.text ?? '',
          googleId: r.raw_place?.id ?? null,
        })),
        city.name as string,
      );
  // Of a park or a thing to do that nobody has said anything of: what its photographs show.
  const pictures = await picturesSay(
    sb,
    unsaid
      .filter(
        (r) =>
          !dry &&
          !says.has(r.id) &&
          !said.has(r.id) &&
          ['outdoors', 'do'].includes(kindOf(r.raw_place as PlaceResult) ?? ''),
      )
      .map((r) => r.id),
  );
  const knownOf = (r: Row) =>
    knownLines([says.get(r.id), ...(said.get(r.id) ?? []), ...(pictures.get(r.id) ?? [])]);
  const wanting = unsaid.filter(
    (r) =>
      !isSchool(r.raw_place as PlaceResult) &&
      // Asked again with nothing known, a place would be left empty again.
      (!again || knownOf(r).length > 0),
  );
  let written = 0;
  if (!dry && wanting.length > 0) {
    const { lines, refused } = await writePlaceLines(
      wanting.map((r) => ({
        id: r.id,
        name: r.raw_place?.displayName?.text ?? '',
        type: r.raw_place?.primaryType?.replace(/_/g, ' ') ?? null,
        known: knownOf(r),
      })),
      city.name as string,
    );
    for (const r of refused) console.log(`  no sentence: ${r.name} — ${r.why}`);
    for (const [id, note] of lines) {
      const before = byId.get(id)?.note ?? null;
      if (tryOnly) {
        const r = byId.get(id);
        if (r) console.log(`  ${r.raw_place?.displayName?.text}: ${note || '(nothing)'}`);
        continue;
      }
      const write = sb.from('pois').update({ note }).eq('id', id);
      const { error: uErr } = await (before === null
        ? write.is('note', null)
        : write.eq('note', before));
      if (!uErr && note) written += 1;
    }
  }
  // A school is not a place to do something (phase1344): its line is its
  // grades, from the state's list (phase1430). One not on it — a private
  // school — is left empty, asked and nothing to say.
  if (!dry && !tryOnly && schools.length > 0) {
    const listed = await readAllPages<{
      name: string;
      city: string | null;
      grade_range: string | null;
      school_type: string | null;
    }>((from, to) =>
      sb
        .from('k12_schools')
        .select('name, city, grade_range, school_type')
        .eq('state', city.state ?? 'GA')
        .order('id')
        .range(from, to),
    );
    for (const r of schools) {
      const p = r.raw_place as PlaceResult;
      const only = schoolOnList(
        { name: p.displayName?.text ?? '', address: p.formattedAddress ?? '' },
        listed,
      );
      const note = only ? gradesLine(only.grade_range, only.school_type === 'charter') : null;
      const { error: uErr } = await sb
        .from('pois')
        .update({ note: note ?? '' })
        .eq('id', r.id)
        .is('note', null);
      if (!uErr && note) written += 1;
    }
  }
  // Said before the line below, which `film:review live` reads as the last.
  if (written > 0) translateLines([slug], 'city');
  console.log(
    `notes … ${unsaid.length} place(s) without one, ${dry ? 'none written (dry)' : `${written} written`}`,
  );
}

/**
 * What a place's name and kind already say in full: a supermarket, a shopping
 * centre, somebody's apartments, a station, a hospital. Its empty sentence is not
 * asked for again (owner 2026-12-30).
 */
const SAYS_ITSELF =
  /supermarket|grocery|convenience|department_store|drugstore|shopping_mall|apartment|condominium|housing|station|park_and_ride|parking|bus_stop|storage|corporate_office|gym|fitness|hospital|medical|university/;
const typeOf = (p: PlaceResult | null) => p?.primaryType ?? '';

/** What the city's last five runs said, newest first. */
async function runsSaid(
  // biome-ignore lint/suspicious/noExplicitAny: an untyped admin client, as in the other admin scripts
  sb: any,
  cityId: string,
): Promise<CityRunSaid[]> {
  const { data, error } = await sb
    .from('city_tour_runs')
    .select(
      'agents:step_results->agent_research->agents, resolved:step_results->resolve->resolved, lines:step_results->script->film->lines',
    )
    .eq('city_id', cityId)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw new Error(`the city's runs not read: ${error.message}`);
  return (data ?? []) as CityRunSaid[];
}

const PICTURES_READ = 6;

/** What the tagger saw in a place's photographs, a few of each, by place id. */
async function picturesSay(
  // biome-ignore lint/suspicious/noExplicitAny: an untyped admin client, as in the other admin scripts
  sb: any,
  ids: readonly string[],
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('poi_id, seen:ai_tags->>description')
      .in('poi_id', ids.slice(i, i + 50))
      .neq('status', 'rejected')
      .not('ai_tags->>description', 'is', null)
      .order('id');
    if (error) throw new Error(`the places' photographs not read: ${error.message}`);
    for (const p of (data ?? []) as { poi_id: string; seen: string }[]) {
      const have = out.get(p.poi_id) ?? [];
      if (have.length < PICTURES_READ)
        out.set(p.poi_id, [...have, `Seen in a photograph: ${p.seen}`]);
    }
  }
  return out;
}

/** A kind showing fewer than this is thin; these are the kinds a model can name places for. */
const FILL_BELOW = 4;
const FILL_KINDS = ['outdoors', 'do', 'eat', 'shop', 'errands'] as const;

/**
 * What the city is known for: the newest research that says, else one call
 * that asks only that (a city researched before phase726).
 */
async function knownPlaces(
  // biome-ignore lint/suspicious/noExplicitAny: an untyped admin client, as in the other admin scripts
  sb: any,
  city: { id: string; name: string; state: string | null },
  /** `--fill`: the city's slug, to ask again for the kinds its page shows few of. */
  fillFor: string | null,
): Promise<KnownPlace[]> {
  if (fillFor) {
    const page = await fetchCityAround(fillFor);
    const shown = new Map((page?.kinds ?? []).map((k) => [k.key, k.places]));
    const thin = FILL_KINDS.filter((k) => (shown.get(k)?.length ?? 0) < FILL_BELOW);
    if (thin.length === 0) return [];
    const have = thin.flatMap((k) => (shown.get(k) ?? []).map((p) => p.name));
    // Names of real places: looked up, not remembered (each is then found on the map).
    const answer = await askWords(buildCityKnownPrompt({ ...city, fill: { kinds: thin, have } }), {
      label: 'known places, more',
      place: city.name,
      search: true,
    });
    if (!answer.ok) {
      console.warn(`  fill call failed: ${answer.error ?? 'no answer'}`);
      return [];
    }
    console.log(`fill … asked for ${thin.join(', ')}`);
    return parseKnownPlaces(answer.text);
  }
  const { data: runs } = await sb
    .from('city_tour_runs')
    .select('step_results')
    .eq('city_id', city.id)
    .order('created_at', { ascending: false })
    .limit(5);
  for (const run of runs ?? []) {
    const agents = (run.step_results?.agent_research?.agents ?? {}) as Record<
      string,
      { parsed?: unknown } | null
    >;
    for (const agent of Object.values(agents)) {
      const named = parseKnownPlaces(agent?.parsed ?? null);
      if (named.length > 0) return named;
    }
  }
  const answer = await askWords(buildCityKnownPrompt(city), {
    label: 'known places',
    place: city.name,
    search: true,
  });
  if (!answer.ok) {
    console.warn(`  known-places call failed: ${answer.error ?? 'no answer'}`);
    return [];
  }
  return parseKnownPlaces(answer.text);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
