/**
 * /admin/people/signups — the addresses agents left on percho.co: for news, or
 * for word when the Android app is out. Nothing writes to them by itself; the
 * file is for whoever does.
 */
import { requireAdmin } from '@/lib/auth/require-admin';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Card, Table } from '../_components/parts';
import { day } from '../_components/words';

export const dynamic = 'force-dynamic';

const SHOWN = 500;

export default async function SignupsPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/auth/continue?redirect=%2Fadmin%2Fpeople%2Fsignups');
  const { data, error, count } = await createUncachedServiceClient()
    .from('agent_signups')
    .select('id, email, wants, place, source, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .limit(SHOWN);
  if (error) throw new Error(`signups read failed: ${error.message}`);
  const total = count ?? data.length;
  return (
    <Card
      title={`${total} ${total === 1 ? 'address' : 'addresses'}`}
      note={`Left on percho.co by agents. Nothing is sent to them automatically.${total > SHOWN ? ` The newest ${SHOWN} are listed; the file has all.` : ''}`}
    >
      {total > 0 ? (
        <a
          href="/api/admin/signups"
          className="mb-3 inline-block rounded-full border border-line px-3 py-1 text-[13px] hover:border-green"
        >
          Download CSV
        </a>
      ) : null}
      <Table
        head={['Email', 'Asked for', 'Would like a tour of', 'Came by', 'When']}
        rows={data.map((r) => ({
          key: r.id,
          cells: [
            r.email,
            r.wants === 'android' ? 'Android app' : 'Agent updates',
            r.place ?? '',
            r.source ?? '',
            day(r.created_at),
          ],
        }))}
      />
    </Card>
  );
}
