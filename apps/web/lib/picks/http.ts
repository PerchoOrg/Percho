/**
 * The body of a Community Picks request, read and checked against its schema
 * (phase888) — the answer to send instead when it does not pass.
 */
import { NextResponse } from 'next/server';
import type { z } from 'zod';

export async function readBody<S extends z.ZodTypeAny>(
  req: Request,
  schema: S,
): Promise<{ data: z.infer<S> } | { response: NextResponse }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { response: NextResponse.json({ error: 'invalid_json' }, { status: 400 }) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      response: NextResponse.json(
        { error: 'invalid_input', issues: parsed.error.flatten() },
        { status: 400 },
      ),
    };
  }
  return { data: parsed.data };
}

export const failed = (where: string, err: unknown) => {
  console.error(`[picks] ${where}`, err instanceof Error ? err.message : err);
  return NextResponse.json({ error: 'server_error' }, { status: 500 });
};
