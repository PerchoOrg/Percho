/**
 * Refresh the Supabase auth session on every request.
 *
 * Used by the Next.js root middleware. Without this, server-side reads of
 * auth state lag behind the client and protected routes flicker between
 * authed/unauthed on navigation.
 */
import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import type { Database } from './database.types';

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Touch the session — refresh tokens if expiring. Nothing is gated here:
  // `/admin` checks for an admin itself (`requireAdmin`).
  await supabase.auth.getUser();

  return response;
}
