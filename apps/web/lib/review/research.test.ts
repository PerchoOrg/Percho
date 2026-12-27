import { describe, expect, it } from 'vitest';
import { answerOf } from './research';

describe('answerOf', () => {
  it('reads an answer from before the facts were asked for, and one that is no answer', () => {
    const old = answerOf({ narrative_angle: 'Quiet.', pois: [{ name: 'Mill', bucket: 'dining' }] });
    expect(old).toMatchObject({ narrative_angle: 'Quiet.', good: [], around: [] });
    expect(old.pois[0]).toMatchObject({ name: 'Mill', why: '', approx_miles: null });
    expect(answerOf(null).pois).toEqual([]);
  });
});
