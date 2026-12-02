import { describe, expect, it } from 'vitest';

import { GET } from './route';

describe('GET /app', () => {
  it('sends the visitor to the App Store page', () => {
    const res = GET();
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://apps.apple.com/app/id6806748456');
  });
});
