import { describe, expect, it } from 'vitest';
import { OUTAGE_TRIES, failureOf, hoursAfterOutage, keepOutcome, outageOf } from './board-try';

// The ends of three logs of 2026-12-24/25, as the board loop's batches left them.
const NO_FOOTAGE = `tag … \r  enhancing 1 photo(s)…      \r  enhancing 1 photo(s)…      8/8 tagged  (579s)
around … 26 new place(s) of 170 found, 19 photo(s), 3 tagged, 50 place note(s), 3 written now  (18s)
plan … 9 fingerprinted · FAILED no shot from the community itself — every photo of its own places was dropped  (13s)

stopped: {"error":"no_community_footage","message":"no shot from the community itself"}
`;
const CREDIT_AT_TAG = `listings … 12 photo(s)  (4s)
tag … [vision-tagger] gemini call failed for 41325e0a-0a6a-42b5-bdb6-23af258c0a53: Error: Gemini vision 402: {
  "error": {
    "code": 402,
    "message": "Your prepayment credits are depleted. Please go to AI Studio to manage your project and billing.",
    "status": "FAILED_PRECONDITION"
  }
}
`;
const CREDIT_AT_PLAN = `around … 30 new place(s) of 112 found, 0 written now (notes call failed: Gemini HTTP 402: {
  "error": { "code": 402 }
})  (9s)
plan … 26 fingerprinted · files.start 402: {
  "error": {
    "code": 402,
    "message": "Your prepayment credits are depleted."
`;
const KILLED_MID_STEP = `photos … 31 photo(s)  (40s)
tag … \r  enhancing 20 photo(s)…      \r  enhancing 19 photo(s)…      `;

describe('failureOf', () => {
  it('names the step a film stopped in and what the log says there', () => {
    expect(failureOf(NO_FOOTAGE)).toEqual({
      step: 'plan',
      why: '9 fingerprinted · FAILED no shot from the community itself — every photo of its own places was dropped (13s)',
    });
    const tag = failureOf(CREDIT_AT_TAG);
    expect(tag?.step).toBe('tag');
    expect(tag?.why).toContain('Gemini vision 402');
    expect(tag?.why).toContain('prepayment credits are depleted');
    expect(failureOf(CREDIT_AT_PLAN)?.step).toBe('plan');
  });

  it('says nothing for a step killed while it drew its progress, and null before any step', () => {
    expect(failureOf(KILLED_MID_STEP)).toEqual({ step: 'tag', why: '' });
    expect(failureOf('Could not find community "x"\n')).toBeNull();
  });
});

describe('outageOf', () => {
  it('tells an outage from the community’s own failure', () => {
    // What the batch says is cut at 240 characters: the cause must be in them.
    const said = (log: string) => {
      const f = failureOf(log);
      return `FAILED at ${f?.step}: ${f?.why.slice(0, 240)}`;
    };
    expect(outageOf(said(CREDIT_AT_TAG))).toBe('Gemini credit');
    expect(outageOf(said(CREDIT_AT_PLAN))).toBe('Gemini credit');
    expect(outageOf(said(NO_FOOTAGE))).toBeNull();
    expect(outageOf('FAILED at start: exit 1')).toBeNull();
    expect(outageOf('nothing said of it by the batch (/logs/x)')).toBeNull();
    expect(outageOf('FAILED at photos: ENOSPC: no space left on device, write')).toBe('disk full');
    expect(outageOf("FAILED at plan: You've hit your usage limit. Try again at 4:40 PM.")).toBe(
      'Codex allowance',
    );
    expect(outageOf('FAILED at resolve: TypeError: fetch failed')).toBe('network');
    expect(outageOf('FAILED at research: getaddrinfo ENOTFOUND places.googleapis.com')).toBe(
      'network',
    );
    // 402 photos is a count, not a refusal.
    expect(outageOf('FAILED at plan: 402 photos and no shot from the community itself')).toBeNull();
    expect(outageOf('ok')).toBeNull();
  });
});

describe('keepOutcome', () => {
  const at = '2026-12-25T12:00:00.000Z';
  const credit = 'FAILED at tag: Gemini vision 402: prepayment credits are depleted';

  it('keeps a board made, and a failure of the community’s own, as its one try', () => {
    const made = keepOutcome({ tried: {} }, 'a', 'ok', at);
    expect(made).toEqual({ tried: { a: { at, said: 'ok' } }, held: {} });
    const failed = keepOutcome(made, 'b', 'FAILED at plan: no shot from the community itself', at);
    expect(failed.tried.b?.said).toBe('FAILED at plan: no shot from the community itself');
    expect(failed.held).toEqual({});
  });

  it('holds a community an outage stopped, and takes it again', () => {
    // A file written before phase1304 has no `held`.
    const once = keepOutcome({ tried: { z: { at, said: 'ok' } } }, 'a', credit, at);
    expect(once.tried).toEqual({ z: { at, said: 'ok' } });
    expect(once.held).toEqual({ a: { at, said: credit, times: 1 } });
    const made = keepOutcome(once, 'a', 'ok', at);
    expect(made.tried.a?.said).toBe('ok');
    expect(made.held).toEqual({});
  });

  it('leaves it for a person after the last of its outage tries', () => {
    let state = keepOutcome({ tried: {} }, 'a', credit, at);
    for (let i = 2; i < OUTAGE_TRIES; i++) state = keepOutcome(state, 'a', credit, at);
    expect(state.held?.a?.times).toBe(OUTAGE_TRIES - 1);
    expect(state.tried.a).toBeUndefined();
    state = keepOutcome(state, 'a', credit, at);
    expect(state.held).toEqual({});
    expect(state.tried.a?.said).toBe(`${credit} (Gemini credit, 3 times: left for a person)`);
  });
});

describe('hoursAfterOutage', () => {
  it('waits longer after each batch an outage stopped, twelve hours at the most', () => {
    expect([1, 2, 3, 4, 5, 6].map(hoursAfterOutage)).toEqual([1, 2, 4, 8, 12, 12]);
  });
});
