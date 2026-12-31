import { describe, expect, it } from 'vitest';
import { filmWordsOf } from './film-words';

const WHOLE = 'a'.repeat(32);
const BODY = 'b'.repeat(32);
const cut = {
  body_stream_uid: BODY,
  // Two 5.5 s shots under a 0.5 s crossfade: 10.5 s, and a 2.4 s end card.
  ordered_clips: [
    { poi_name: 'The gate', label_distance: '0 mi', duration_s: 5.5 },
    { poi_name: 'The lake', label_distance: '1.2 mi', duration_s: 5.5, end_card_s: 2.4 },
  ],
  cues: [{ start_s: 0, end_s: 2.1, text: 'Past the gate' }],
};

describe('filmWordsOf', () => {
  it('is measured on the cut the id names: the one without the end card, or the whole', () => {
    expect(filmWordsOf(cut, BODY, true).subtitles[0]?.to).toBe(0.2);
    expect(filmWordsOf(cut, WHOLE, true).subtitles[0]?.to).toBe(0.1628);
  });

  it("says how far a community's places are, and a city's by name alone", () => {
    expect(filmWordsOf(cut, BODY, true).segments.map((s) => s.distance)).toEqual([
      '0 mi',
      '1.2 mi',
    ]);
    expect(filmWordsOf(cut, BODY, false).segments).toEqual([
      { name: 'The gate', endFraction: expect.any(Number) },
      { name: 'The lake', endFraction: 1 },
    ]);
  });

  it("has no subtitles for an agent's Spotlight, as the feed had none", () => {
    expect(filmWordsOf({ ...cut, agent_film_id: 'f1' }, WHOLE, true).subtitles).toEqual([]);
  });
});
