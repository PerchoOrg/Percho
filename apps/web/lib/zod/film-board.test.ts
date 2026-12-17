import { describe, expect, it } from 'vitest';
import { boardActionBody } from './film-board';

describe('boardActionBody', () => {
  it('takes a board waiting for photos back to review (phase1062)', () => {
    expect(boardActionBody.safeParse({ action: 'reopen' }).success).toBe(true);
  });

  it('refuses an action it does not know and a send-back with no marks', () => {
    expect(boardActionBody.safeParse({ action: 'delete' }).success).toBe(false);
    expect(boardActionBody.safeParse({ action: 'send-back', marks: [] }).success).toBe(false);
  });
});
