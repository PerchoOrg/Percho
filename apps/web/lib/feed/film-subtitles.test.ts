import { subtitleAt } from '@percho/shared/subtitles';
import { describe, expect, it } from 'vitest';
import { filmSubtitles } from './film-subtitles';

// Two clips of 5.5 s joined by a 0.5 s crossfade, and no end card — as the
// worker records a Percho film (`film_timeline.py`): a 10.5 s film.
const CLIPS = [
  { poi_name: 'Entrance', duration_s: 5.5 },
  { poi_name: 'Clubhouse', duration_s: 5.5, end_card_s: 0 },
];

describe('filmSubtitles', () => {
  it("turns each phrase's seconds into fractions of the film", () => {
    const subs = filmSubtitles(
      [
        { start_s: 0, end_s: 2.1, text: 'Waterhaven anchors daily life' },
        { start_s: 2.1, end_s: 4.2, text: 'around a brick clubhouse,' },
      ],
      CLIPS,
    );
    expect(subs).toEqual([
      { from: 0, to: 0.2, text: 'Waterhaven anchors daily life' },
      { from: 0.2, to: 0.4, text: 'around a brick clubhouse,' },
    ]);
  });

  it('says where a sentence starts and how a phrase is written, where the cue does', () => {
    const subs = filmSubtitles(
      [
        { start_s: 0, end_s: 2.1, text: 'You can swim', starts: true, punctuated: 'You can swim,' },
        { start_s: 2.1, end_s: 4.2, text: 'or play', starts: 'no', punctuated: 4 },
      ],
      CLIPS,
    );
    expect(subs).toEqual([
      { from: 0, to: 0.2, text: 'You can swim', starts: true, punctuated: 'You can swim,' },
      { from: 0.2, to: 0.4, text: 'or play' },
    ]);
  });

  it('measures the body cut without the end card an older row assumes', () => {
    const old = CLIPS.map(({ poi_name, duration_s }) => ({ poi_name, duration_s }));
    const cues = [{ start_s: 0, end_s: 2.1, text: 'One.' }];
    expect(filmSubtitles(cues, old, true)[0]?.to).toBe(0.2);
    // The whole cut of such a row is taken to carry a 2.4 s card.
    expect(filmSubtitles(cues, old, false)[0]?.to).toBe(0.1628);
  });

  it('is empty for a film without cues or a clip list it cannot read', () => {
    expect(filmSubtitles(undefined, CLIPS)).toEqual([]);
    expect(filmSubtitles(null, CLIPS)).toEqual([]);
    expect(filmSubtitles({ cues: [] }, CLIPS)).toEqual([]);
    expect(filmSubtitles([{ start_s: 0, end_s: 1, text: 'Hi.' }], [])).toEqual([]);
  });

  it('leaves out a phrase it cannot read and keeps the rest', () => {
    const subs = filmSubtitles(
      [
        { start_s: 3, end_s: 2, text: 'backwards' },
        { start_s: 1.05, end_s: 2.1, text: 'Fine.' },
        { start_s: 0, end_s: 1, text: '  ' },
      ],
      CLIPS,
    );
    expect(subs.map((s) => s.text)).toEqual(['Fine.']);
  });

  it('is read off the playback position, with nothing between lines', () => {
    const subs = filmSubtitles(
      [
        { start_s: 0, end_s: 2.1, text: 'One.' },
        { start_s: 4.2, end_s: 6.3, text: 'Two.' },
      ],
      CLIPS,
    );
    expect(subtitleAt(subs, 0.1)?.text).toBe('One.');
    expect(subtitleAt(subs, 0.3)).toBeNull();
    expect(subtitleAt(subs, 0.5)?.text).toBe('Two.');
    expect(subtitleAt(subs, 0.9)).toBeNull();
  });
});
