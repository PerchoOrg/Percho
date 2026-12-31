import type { TypedClient } from '@/lib/supabase/server';
import { describe, expect, it } from 'vitest';
import { readTeam } from './people-read';

type Row = Record<string, unknown>;

/** Tables of rows; of the filters only `.in()` is kept, the one the team is read by. */
function client(tables: Record<string, Row[]>): TypedClient {
  const from = (table: string) => {
    let rows = tables[table] ?? [];
    const query = {
      select: () => query,
      order: () => query,
      neq: () => query,
      in: (column: string, values: unknown[]) => {
        rows = rows.filter((r) => values.includes(r[column]));
        return query;
      },
      range: (a: number, b: number) => Promise.resolve({ data: rows.slice(a, b + 1), error: null }),
    };
    return query;
  };
  return { from } as unknown as TypedClient;
}

describe('who is ours', () => {
  it('leaves out the phones of admins and demo accounts, and every simulator, signed in or not', async () => {
    const team = await readTeam(
      client({
        agents: [
          { user_id: 'admin', is_admin: true, email: 'someone@example.com' },
          { user_id: 'demo-agent', is_admin: false, email: 'demo@percho.co' },
          { user_id: 'agent', is_admin: false, email: 'agent@example.com' },
        ],
        buyers: [
          { user_id: 'demo-buyer', email: 'buyer@percho.co' },
          { user_id: 'buyer', email: 'buyer@example.com' },
        ],
        mobile_events: [
          { install_id: 'admin-phone', user_id: 'admin' },
          { install_id: 'emulator', user_id: 'demo-agent' },
          { install_id: 'review-phone', user_id: 'demo-buyer' },
          { install_id: 'agent-phone', user_id: 'agent' },
          { install_id: 'buyer-phone', user_id: 'buyer' },
          { install_id: 'nobody-signed-in', user_id: null },
        ],
        simulator_installs: [{ install_id: 'simulator' }],
      }),
    );
    expect([...team.users].sort()).toEqual(['admin', 'demo-agent', 'demo-buyer']);
    expect(Object.fromEntries(team.phones)).toEqual({
      'admin-phone': 'team',
      emulator: 'team',
      'review-phone': 'team',
      simulator: 'simulator',
    });
  });
});
