/**
 * Android App Links (phase1232). Android fetches this when the app is
 * installed, to learn that the site's links may open in it — see
 * `lib/share/app-links.ts`. The path has a dot in it, so the middleware's
 * matcher never runs here.
 */
import { androidAssetLinks } from '@/lib/share/app-links';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(androidAssetLinks());
}
