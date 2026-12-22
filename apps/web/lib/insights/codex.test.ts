import { describe, expect, it } from 'vitest';
import { isCodexModel, parseCodexStderr } from './codex';

describe('parseCodexStderr', () => {
  it('counts web searches and reads the token total', () => {
    const err = [
      'OpenAI Codex v0.147.0',
      'model: gpt-5.6-sol',
      'web search: "2895 Shurburne Drive" Alpharetta ...',
      'web search: ',
      'web search: site:roswellgov.com Shurburne ...',
      'codex',
      '{"cards":[]}',
      'tokens used',
      '129,942',
    ].join('\n');
    expect(parseCodexStderr(err)).toEqual({ searches: 3, tokens: 129942 });
  });

  it('is honest about missing counters', () => {
    expect(parseCodexStderr('nothing here')).toEqual({ searches: 0, tokens: null });
  });
});

describe('isCodexModel', () => {
  it('knows a Codex model from the others a step may name', () => {
    expect(isCodexModel('gpt-6.3-astra')).toBe(true);
    expect(isCodexModel('gemini-4-neon')).toBe(false);
    expect(isCodexModel('claude-opus-5-5')).toBe(false);
    expect(isCodexModel(undefined)).toBe(false);
  });
});
