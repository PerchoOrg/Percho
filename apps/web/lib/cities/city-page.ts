import { basicPlace, readStills } from '@/lib/basic-cards/stills';
import { cityUnitId } from '@/lib/feed/pool-focus';
import { streamPosterSmallUrl } from '@/lib/feed/vertical-videos';
import { createUncachedServiceClient } from '@/lib/supabase/server';

const CUTS = 'city_tour_assemblies';

/**
 * A city's page in the app and its photograph, for the row on a community's
 * page that leads up to it (phase1612). Undefined where `fetchCityDetail` has
 * no page to give: a city neither on show with its research nor with a basic
 * card. Never throws: the community's page is worth showing without the row.
 */
export async function fetchCityPage(
  city: string | null,
  state: string | null,
): Promise<{ slug: string; photo?: string } | undefined> {
  const slug = cityUnitId(city, state)?.slice('city:'.length);
  if (!slug) return undefined;
  try {
    const service = createUncachedServiceClient();
    const [shown, basic] = await Promise.all([
      service
        .from('cities')
        .select(`slug, ${CUTS}(cf_stream_uid)`)
        .eq('slug', slug)
        .eq('status', 'active')
        .not('profile', 'is', null)
        .eq(`${CUTS}.status`, 'ready')
        .not(`${CUTS}.cf_stream_uid`, 'is', null)
        .order('created_at', { referencedTable: CUTS, ascending: false })
        .limit(1, { referencedTable: CUTS })
        .maybeSingle(),
      basicPlace(service, 'city', slug),
    ]);
    if (shown.error) throw new Error(shown.error.message);
    if (!shown.data && !basic) return undefined;
    const uid = shown.data?.city_tour_assemblies[0]?.cf_stream_uid;
    const photo = uid
      ? streamPosterSmallUrl(uid)
      : basic
        ? (await readStills(service, 'city', [basic])).get(basic)?.[0]?.thumbUrl
        : undefined;
    return { slug, ...(photo ? { photo } : {}) };
  } catch (err) {
    console.warn('[community] city page unavailable', err);
    return undefined;
  }
}
