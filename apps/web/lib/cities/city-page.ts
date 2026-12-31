import { basicPlace } from '@/lib/basic-cards/stills';
import { cityUnitId } from '@/lib/feed/pool-focus';
import { createUncachedServiceClient } from '@/lib/supabase/server';

/**
 * The slug of a city's page in the app, for the way up from a community's
 * (phase1609). Undefined where `fetchCityDetail` has no page to give: a city
 * neither on show with its research nor with a basic card. Never throws: the
 * community's page is worth showing with its city as text.
 */
export async function fetchCityPage(
  city: string | null,
  state: string | null,
): Promise<string | undefined> {
  const slug = cityUnitId(city, state)?.slice('city:'.length);
  if (!slug) return undefined;
  try {
    const service = createUncachedServiceClient();
    const [shown, basic] = await Promise.all([
      service
        .from('cities')
        .select('slug')
        .eq('slug', slug)
        .eq('status', 'active')
        .not('profile', 'is', null)
        .maybeSingle(),
      basicPlace(service, 'city', slug),
    ]);
    if (shown.error) throw new Error(shown.error.message);
    return shown.data || basic ? slug : undefined;
  } catch (err) {
    console.warn('[community] city page unavailable', err);
    return undefined;
  }
}
