import { describe, expect, it } from 'vitest';
import { LINE_ROOM_MAX_SHOT_S, roomForLines } from './line-room';

const shot = (duration_s: number, engine = 'kenburns') => ({ duration_s, engine });

describe('roomForLines', () => {
  it("gives a last line its time (Palisades: 'Costco, four minutes away.' over 2.5 s)", () => {
    const shots = [shot(4), shot(4), shot(2.5)];
    const out = roomForLines(shots, [
      { text: 'A pool and a clubhouse.', startClip: 0, endClip: 1 },
      { text: 'Costco, four minutes away.', startClip: 2, endClip: 2 },
    ]);
    // 4 words at 2.3 a second + the gap = 2.09 s: the 2.5 s shot is enough.
    expect(out.map((s) => s.duration_s)).toEqual([4, 4, 2.5]);
    const tight = roomForLines(
      [shot(4), shot(2)],
      [{ text: 'Publix, Ace Hardware, and Dynamo Swim Club sit close.', startClip: 1, endClip: 1 }],
    );
    // 9 words need 4.26 s; the 2 s shot grows to 4.5.
    expect(tight[1]?.duration_s).toBe(4.5);
    expect(tight[0]?.duration_s).toBe(4);
  });

  it('lengthens the shortest shots first and leaves Seedance alone', () => {
    const out = roomForLines(
      [shot(4, 'seedance'), shot(2), shot(3)],
      [{ text: Array(23).fill('word').join(' '), startClip: 0, endClip: 2 }],
    );
    // Needs 10.35 s on screen; has 9 − 1.5 + 0.5 = 8 → 2.5 s more.
    expect(out[0]?.duration_s).toBe(4);
    expect(out[1]?.duration_s).toBe(4);
    expect(out[2]?.duration_s).toBe(3.5);
  });

  it('stops at the ceiling and never shortens', () => {
    const out = roomForLines([shot(3)], [{ text: Array(60).fill('w').join(' '), startClip: 0 }]);
    expect(out[0]?.duration_s).toBe(LINE_ROOM_MAX_SHOT_S);
    const roomy = roomForLines([shot(4.5)], [{ text: 'Short.', startClip: 0, endClip: 0 }]);
    expect(roomy[0]?.duration_s).toBe(4.5);
  });
});
