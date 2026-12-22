import { describe, expect, it } from 'vitest';
import {
  type ResearchAttempt,
  type ResearchMode,
  carriedResearch,
  researchOnPlan,
  researchWithFallback,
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

describe('researchWithFallback', () => {
  it('uses the search and asks nothing more when it names places', async () => {
    const c = calls({ grounded: answer(['Webb Bridge Park']), from_memory: answer(['x']) });
    const r = await researchWithFallback(c.call);
    expect(c.asked).toEqual(['grounded']);
    expect(r).toMatchObject({ ok: true, mode: 'grounded' });
    expect(r.parsed?.pois).toHaveLength(1);
  });

  it("answers from memory when the search times out, and keeps the search's error", async () => {
    const c = calls({
      grounded: { ok: false, text: '', error: 'no answer after 600 s' },
      from_memory: answer(['Avalon', 'Halcyon']),
    });
    const r = await researchWithFallback(c.call);
    expect(c.asked).toEqual(['grounded', 'from_memory']);
    expect(r).toMatchObject({
      ok: true,
      mode: 'from_memory',
      grounded_error: 'no answer after 600 s',
    });
    expect(r.parsed?.pois).toHaveLength(2);
  });

  it('treats a search answer that names no place as a failed search', async () => {
    const c = calls({
      grounded: { ok: true, text: 'I could not find it.' },
      from_memory: answer(['a']),
    });
    expect(await researchWithFallback(c.call)).toMatchObject({
      mode: 'from_memory',
      grounded_error: 'the answer named no place',
    });
  });

  it('fails when neither answers', async () => {
    const c = calls({
      grounded: { ok: false, text: '', error: 'Gemini HTTP 503' },
      from_memory: { ok: false, text: '', error: 'Gemini HTTP 503' },
    });
    expect(await researchWithFallback(c.call)).toMatchObject({
      ok: false,
      parsed: null,
      error: 'Gemini HTTP 503',
      grounded_error: 'Gemini HTTP 503',
    });
  });
});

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
