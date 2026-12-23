import { describe, expect, it } from 'vitest';
import { agentMessageSchema, buyerMessageSchema, mediaSlotsSchema } from './messages';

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

describe('photos and videos', () => {
  const photo = { path: `u/${id}/${other}.jpg`, kind: 'photo', w: 3024, h: 4032, s: null };
  it('go with no words', () => {
    expect(agentMessageSchema.safeParse({ id, body: '', media: [photo] }).success).toBe(true);
  });
  it('are six at most, and a video a minute', () => {
    const seven = Array.from({ length: 7 }, () => photo);
    expect(agentMessageSchema.safeParse({ id, body: '', media: seven }).success).toBe(false);
    const long = { ...photo, kind: 'video', s: 75 };
    expect(agentMessageSchema.safeParse({ id, body: '', media: [long] }).success).toBe(false);
  });
  it('are asked a place for by what each is', () => {
    expect(mediaSlotsSchema.safeParse({ items: [{ mime: 'video/mp4' }] }).success).toBe(true);
    expect(mediaSlotsSchema.safeParse({ items: [{ mime: 'application/pdf' }] }).success).toBe(
      false,
    );
    expect(mediaSlotsSchema.safeParse({ items: [] }).success).toBe(false);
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
