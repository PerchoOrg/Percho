import { describe, expect, it } from 'vitest';
import { BGM_STYLES, TRACKS_PER_STYLE, styledTrack } from './styles';

describe('styledTrack', () => {
  const all = BGM_STYLES.flatMap((s) =>
    Array.from({ length: TRACKS_PER_STYLE }, (_, n) => styledTrack(s, n)),
  );

  it('asks for no two tracks in the same words, and names none alike', () => {
    // The library had four "Maple Street" and five "Warm Welcome".
    expect(new Set(all.map((t) => t.brief)).size).toBe(all.length);
    expect(new Set(all.map((t) => t.title)).size).toBe(all.length);
  });

  it('gives a style every one of its leads', () => {
    for (const s of BGM_STYLES) {
      const briefs = Array.from({ length: TRACKS_PER_STYLE }, (_, n) => styledTrack(s, n).brief);
      for (const lead of s.leads) expect(briefs.some((b) => b.includes(lead))).toBe(true);
    }
  });
});
