import { describe, expect, it } from 'vitest';
import { csvEscape } from './csv';

describe('csvEscape', () => {
  it('makes text of what a spreadsheet would run', () => {
    expect(csvEscape('=1+1')).toBe("'=1+1");
    expect(csvEscape('Cary, NC')).toBe('"Cary, NC"');
    expect(csvEscape(null)).toBe('');
  });
});
