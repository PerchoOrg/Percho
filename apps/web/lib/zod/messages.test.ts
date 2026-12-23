import { describe, expect, it } from 'vitest';
import { agentMessageSchema, buyerMessageSchema } from './messages';

const id = '0b1e7b2e-6d0f-4c58-9a51-2f3d4e5a6b7c';
const other = '1c2f8c3f-7e10-4d69-8b62-3a4e5f6b7c8d';

describe('agentMessageSchema', () => {
  it('takes words', () => {
    expect(agentMessageSchema.safeParse({ id, body: ' Hello ' }).data?.body).toBe('Hello');
  });
  it('takes a community or a home with no words', () => {
    expect(agentMessageSchema.safeParse({ id, body: '', communityId: other }).success).toBe(true);
    expect(agentMessageSchema.safeParse({ id, body: '', listingId: other }).success).toBe(true);
  });
  it('refuses a message of nothing', () => {
    expect(agentMessageSchema.safeParse({ id, body: '   ' }).success).toBe(false);
  });
});

describe('buyerMessageSchema', () => {
  it('takes a home from Saved with no words', () => {
    const parsed = buyerMessageSchema.safeParse({ id, agentId: other, body: '', listingId: other });
    expect(parsed.success).toBe(true);
  });
  it('refuses a message of nothing', () => {
    expect(buyerMessageSchema.safeParse({ id, agentId: other, body: '' }).success).toBe(false);
  });
});
