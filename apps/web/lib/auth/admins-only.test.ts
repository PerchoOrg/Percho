import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdmin = vi.fn();
const redirect = vi.fn((to: string) => {
  throw new Error(`redirect ${to}`);
});
vi.mock('./require-admin', () => ({ requireAdmin }));
vi.mock('next/navigation', () => ({ redirect }));
// `cache` is the server build's; the answer is asked anew each time here.
vi.mock('react', () => ({ cache: (f: unknown) => f }));

const { adminsOnly } = await import('./admins-only');

describe('adminsOnly', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lets an admin through', async () => {
    requireAdmin.mockResolvedValue({ id: 'a', is_admin: true });
    await expect(adminsOnly('/watch/c/windward')).resolves.toBeUndefined();
    expect(redirect).not.toHaveBeenCalled();
  });

  it('sends anyone else to the film, signed in or not', async () => {
    requireAdmin.mockResolvedValue(null);
    await expect(adminsOnly('/watch/c/windward')).rejects.toThrow('redirect /watch/c/windward');
  });

  it('stays shut when the account cannot be read', async () => {
    requireAdmin.mockRejectedValue(new Error('down'));
    await expect(adminsOnly('/watch/c/windward')).rejects.toThrow('down');
  });
});
