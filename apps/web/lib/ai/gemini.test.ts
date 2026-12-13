import { describe, expect, it } from 'vitest';
import { geminiCost, geminiUsage } from './gemini';

describe('gemini ledger arithmetic', () => {
  it('reads tokens from usageMetadata, missing counts as zero', () => {
    expect(
      geminiUsage({ usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 300 } }),
    ).toEqual({ input: 1200, output: 300, thinking: 0 });
    expect(geminiUsage({})).toEqual({ input: 0, output: 0, thinking: 0 });
  });

  it('bills thinking as output', () => {
    // gemini-4-carbon: $4 in, $20 out per million.
    expect(
      geminiCost('gemini-4-carbon', { input: 1_000_000, output: 500_000, thinking: 500_000 }),
    ).toBeCloseTo(24);
  });

  it('names no cost for a model whose price is not in the table', () => {
    expect(geminiCost('gemini-unknown', { input: 10, output: 10, thinking: 0 })).toBeNull();
  });
});
