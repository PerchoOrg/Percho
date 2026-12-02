import { APP_STORE_URL } from '@/lib/share/app-links';

/**
 * `percho.co/app` — the address said aloud or printed when the App Store
 * search fails someone (phase541: it finds Percho under "percho" only, not
 * "perch" or "purcho"). Temporary, so it can point elsewhere later.
 */
export function GET() {
  return Response.redirect(APP_STORE_URL, 307);
}
