import { describe, expect, it } from 'vitest';
import { claudeCost, isClaudeModel, ledgerTotal } from '../claude';
import { withSearchBudget } from '../search-budget';

const none = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0 };

describe('isClaudeModel', () => {
  it('sends only claude-* settings to Claude', () => {
    expect(isClaudeModel('claude-opus-5-5')).toBe(true);
    expect(isClaudeModel('gemini-4-carbon')).toBe(false);
    expect(isClaudeModel(undefined)).toBe(false);
  });
});

describe('claudeCost', () => {
  it('prices tokens and searches at list price', () => {
    // 200k in × $4 + 20k out × $20 + 10 searches × $0.01
    expect(
      claudeCost('claude-opus-5-5', { ...none, input: 200_000, output: 20_000, searches: 10 }),
    ).toBeCloseTo(1.3);
  });
  it('prices cache reads and writes apart from plain input', () => {
    expect(
      claudeCost('claude-opus-5-5', { ...none, cacheRead: 1_000_000, cacheWrite: 1_000_000 }),
    ).toBeCloseTo(5.2);
  });
  it('prices a model it does not know as the dearest, never as free', () => {
    expect(claudeCost('claude-new-9', { ...none, input: 1_000_000 })).toBe(10);
  });
});

describe('ledgerTotal', () => {
  it('adds the cost of every line and skips a half-written one', () => {
    const text = ['{"cost":0.5}', '{"cost":1.25,"ok":false}', '{"cost":', '', '{"label":"x"}'].join(
      '\n',
    );
    expect(ledgerTotal(text)).toBeCloseTo(1.75);
  });
});

describe('withSearchBudget', () => {
  it('tells the model its limits and what to find first', () => {
    const p = withSearchBudget('Research X.', 'schools first');
    expect(p.startsWith('Research X.')).toBe(true);
    expect(p).toContain('at most 25 web searches and 15 page fetches');
    expect(p).toContain('Plan before your first search: schools first');
  });
  it('still states the budget with no plan', () => {
    expect(withSearchBudget('Q')).toContain('Plan before your first search.');
  });
});
