import { describe, expect, it } from 'vitest';
import { asKenBurns } from './generate';

describe('asKenBurns (phase841)', () => {
  const shots = [
    {
      photo_id: 'statue',
      engine: 'seedance',
      move: 'camera_fixed',
      prompt: 'A bronze statue…',
      ai_generated: true,
      duration_s: 4,
    },
    {
      photo_id: 'aerial',
      engine: 'seedance',
      move: 'drift_in',
      prompt: 'Aerial…',
      ai_generated: true,
      duration_s: 4,
    },
    {
      photo_id: 'pool',
      engine: 'kenburns',
      move: 'pan_lr',
      prompt: null,
      ai_generated: false,
      duration_s: 3,
    },
  ];
  it('turns a Seedance shot with no clip into a push-in on the same photo', () => {
    const { shots: out, swapped } = asKenBurns(shots, new Set(['aerial']));
    expect(swapped).toEqual(['statue']);
    expect(out[0]).toMatchObject({
      photo_id: 'statue',
      engine: 'kenburns',
      move: 'push_in',
      prompt: null,
      ai_generated: false,
      duration_s: 4,
    });
    expect(out[1]).toBe(shots[1]);
  });
  it('leaves a local shot alone, ready or not — generate requeues those', () => {
    const { shots: out, swapped } = asKenBurns(shots, new Set(['statue', 'aerial']));
    expect(swapped).toEqual([]);
    expect(out).toEqual(shots);
  });
});
