import { NEAR_HEADER, nearOf } from '@/lib/feed/near';
import { updateSession } from '@/lib/supabase/middleware';
import type { NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const response = await updateSession(request);
  // Here and not in the route: the feed's answer is the CDN's, one for everyone.
  if (request.nextUrl.pathname === '/api/mobile/feed') {
    const near = nearOf(request.headers);
    if (near) response.headers.set(NEAR_HEADER, near);
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     *   - _next/static (static files)
     *   - _next/image (image optimization)
     *   - favicon.ico, robots.txt, sitemap.xml
     *   - any file with an extension
     */
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.).*)',
  ],
};
