import { describe, expect, it } from 'vitest';
import { censusName } from './census';

describe('censusName', () => {
  it('asks for a city one with its county by the name the Census Bureau lists', () => {
    expect(censusName('Macon', 'GA')).toBe('Macon-Bibb County');
    expect(censusName('Athens', 'GA')).toBe('Athens-Clarke County unified government (balance)');
  });

  it('leaves every other city, and the same name in another state, as it is', () => {
    expect(censusName('Columbus', 'GA')).toBe('Columbus');
    expect(censusName('Athens', 'OH')).toBe('Athens');
  });
});
