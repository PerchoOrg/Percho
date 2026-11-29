import { describe, expect, it } from 'vitest';
import { FOOTAGE_MAX_S, asFootage } from './shots';

const shot = (photo_id: string, duration_s = 3) => ({
  photo_id,
  engine: 'seedance',
  move: 'push_in',
  prompt: 'slow push',
  ai_generated: true,
  duration_s,
});

describe('asFootage', () => {
  it('plays a video frame as its video, and leaves photos alone', () => {
    const [video, photo] = asFootage([shot('v', 3), shot('p', 3)], new Map([['v', 12]]));
    expect(video).toMatchObject({ engine: 'footage', move: null, prompt: null, ai_generated: false });
    expect(video?.duration_s).toBe(3.5);
    expect(photo).toMatchObject({ engine: 'seedance', move: 'push_in' });
  });

  it('never runs past the video, less a second, nor past the cap', () => {
    expect(asFootage([shot('v', 4)], new Map([['v', 3.2]]))[0]?.duration_s).toBe(2.2);
    expect(asFootage([shot('v', 6)], new Map([['v', 60]]))[0]?.duration_s).toBe(FOOTAGE_MAX_S);
    expect(asFootage([shot('v', 4)], new Map([['v', 1.2]]))[0]?.duration_s).toBe(1.5);
  });
});
