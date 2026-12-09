/**
 * /api/admin/city-tour — POST { name, state }: a new city for the film
 * pipeline (phase843). See `lib/cities/add-city.ts`.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { addCity } from '@/lib/cities/add-city';
import { createServiceClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';

export const runtime = 'nodejs';

const body = z.object({
  name: z.string().trim().min(2).max(60),
  state: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/),
});

export async function POST(req: Request) {
  const admin = await requireAdmin();
  if (!admin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: 'a city name and a two-letter state' }, { status: 400 });
  }
  try {
    const result = await addCity(createServiceClient(), parsed.data);
    return 'error' in result
      ? NextResponse.json(result, { status: 409 })
      : NextResponse.json({ ok: true, city: result });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'could not add the city' },
      { status: 500 },
    );
  }
}
