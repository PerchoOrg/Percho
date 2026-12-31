import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * With no `maxDuration` a handler runs until the platform's own limit: four of
 * them waited 300 s each on a database that did not answer (2026-12-31).
 */
describe('the routes a phone calls', () => {
  const api = join(__dirname, '../../app/api');
  const routes = [join(api, 'mobile'), join(api, 'photo')].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('route.ts'))
      .map((f) => join(dir, f)),
  );

  it('each give up at a time of their own', () => {
    expect(routes.length).toBeGreaterThan(50);
    const without = routes.filter(
      (f) => !/^export const maxDuration = \d+;$/m.test(readFileSync(f, 'utf8')),
    );
    expect(without).toEqual([]);
  });
});
