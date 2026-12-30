/** GET /api/admin/signups — the addresses agents left on the site, as a CSV file. */

import { requireAdmin } from '@/lib/auth/require-admin';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { csvEscape } from '@/lib/utils/csv';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const sb = createUncachedServiceClient();
  const rows = await readAllPages((from, to) =>
    sb
      .from('agent_signups')
      .select('created_at, email, wants, place, source')
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  const lines = [
    'created_at,email,wants,place,source',
    ...rows.map((r) =>
      [r.created_at, r.email, r.wants, r.place, r.source].map(csvEscape).join(','),
    ),
  ];
  return new NextResponse(`${lines.join('\r\n')}\r\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="percho-agent-signups-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
