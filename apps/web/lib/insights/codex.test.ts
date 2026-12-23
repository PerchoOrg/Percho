import { describe, expect, it } from 'vitest';
import { isCodexModel, readRun, runName } from './codex';

describe('readRun', () => {
  const item = (type: string, text?: string) => ({
    method: 'item/completed',
    params: { item: { type, text } },
  });
  const used = (inputTokens: number, cachedInputTokens: number, outputTokens: number) => ({
    method: 'thread/tokenUsage/updated',
    params: { tokenUsage: { total: { inputTokens, cachedInputTokens, outputTokens } } },
  });

  it('takes the last message for the answer, and the last count', () => {
    expect(
      readRun([
        item('agentMessage', 'I’ll check the original announcement.'),
        item('webSearch'),
        used(9000, 0, 40),
        item('webSearch'),
        item('agentMessage', '{"year": 2020}\n'),
        used(21874, 20259, 78),
        { method: 'turn/completed', params: { turn: { status: 'completed', error: null } } },
      ]),
    ).toEqual({ text: '{"year": 2020}', searches: 2, tokens: 1693 });
  });

  it('is honest about missing counters', () => {
    expect(readRun([])).toEqual({ text: '', searches: 0, tokens: null });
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

describe('runName', () => {
  it('names a run by its place and its job, not by an id', () => {
    const id = 'fc08d9ec-45fa-47ed-9875-c4041b95da31';
    expect(runName(`fact check ${id}`, 'Evanshire')).toBe('Evanshire · fact check');
    expect(runName(`research ${id}`)).toBe('research');
    expect(runName('codex')).toBe('codex');
  });
});
