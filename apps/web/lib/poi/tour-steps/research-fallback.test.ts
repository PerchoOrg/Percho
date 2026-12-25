import { describe, expect, it } from 'vitest';
import {
  type ResearchAttempt,
  type ResearchMode,
  carriedResearch,
  researchOnPlan,
} from './research';

const answer = (names: string[]): ResearchAttempt => ({
  ok: true,
  text: JSON.stringify({ pois: names.map((name) => ({ name })) }),
});
const calls = (byMode: Record<ResearchMode, ResearchAttempt>) => {
  const asked: ResearchMode[] = [];
  return {
    asked,
    call: async (mode: ResearchMode) => {
      asked.push(mode);
      return byMode[mode];
    },
  };
};

describe('researchOnPlan', () => {
  it('asks once, and never answers from memory when the allowance is spent', async () => {
    const c = calls({
      grounded: { ok: false, text: '', error: "You've hit your usage limit." },
      from_memory: answer(['Avalon']),
    });
    const r = await researchOnPlan(c.call);
    expect(c.asked).toEqual(['grounded']);
    expect(r).toMatchObject({ ok: false, parsed: null, error: "You've hit your usage limit." });
  });

  it('is done when the search names places', async () => {
    const c = calls({ grounded: answer(['Harmony Park']), from_memory: answer(['x']) });
    expect(await researchOnPlan(c.call)).toMatchObject({ ok: true, mode: 'grounded' });
  });

  it('takes an answer that names no place for a failure', async () => {
    const c = calls({
      grounded: { ok: true, text: 'I could not find it.' },
      from_memory: answer(['a']),
    });
    expect(await researchOnPlan(c.call)).toMatchObject({
      ok: false,
      parsed: null,
      error: 'the answer named no place',
    });
  });
});

describe('carriedResearch', () => {
  const research = { agents: { gemini_a: { ok: true } } };

  it('carries a successful research answer and nothing else of the run', () => {
    expect(
      carriedResearch({ agent_research: research, resolve: { resolved: [] }, tag: { kept: 3 } }),
    ).toEqual({ agent_research: research });
  });

  it('carries nothing from a run whose research failed', () => {
    expect(carriedResearch({ agent_research: { agents: { gemini_a: { ok: false } } } })).toBeNull();
    expect(carriedResearch({ tag: { kept: 3 } })).toBeNull();
    expect(carriedResearch(null)).toBeNull();
  });
});
