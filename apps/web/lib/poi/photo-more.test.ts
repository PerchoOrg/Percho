import { describe, expect, it } from 'vitest';
import { MORE_RULE, moreOf, readMore } from './photo-more';

describe('a photograph’s second reading', () => {
  it('keeps the four answers', () => {
    expect(
      readMore('{"appeal": 4, "part": "pool", "in_use": true, "elsewhere": null}', true),
    ).toEqual({ appeal: 4, part: 'pool', in_use: true, elsewhere: null, rule: MORE_RULE });
  });

  it('reads through a fence and holds appeal to one … five', () => {
    expect(
      readMore('```json\n{"appeal": 7, "part": "sign", "in_use": false}\n```', false)?.appeal,
    ).toBe(5);
    expect(readMore('{"appeal": 0.2, "part": "sign"}', false)?.appeal).toBe(1);
  });

  it('calls a part it was not offered `other`', () => {
    expect(readMore('{"appeal": 3, "part": "aerial_overview"}', false)?.part).toBe('other');
  });

  it('keeps another place only of a photograph filed as a community’s own', () => {
    const answer =
      '{"appeal": 4, "part": "overview", "in_use": false, "elsewhere": {"kind": "university campus", "name": "Georgia Institute of Technology"}}';
    expect(readMore(answer, true)?.elsewhere).toEqual({
      kind: 'university campus',
      name: 'Georgia Institute of Technology',
    });
    // The model answers it for a library too, whatever the prompt says.
    expect(readMore(answer, false)?.elsewhere).toBeNull();
  });

  it('keeps a place it could not name, and none without a kind', () => {
    expect(
      readMore(
        '{"appeal": 3, "part": "street", "elsewhere": {"kind": "town square", "name": null}}',
        true,
      )?.elsewhere,
    ).toEqual({ kind: 'town square', name: null });
    expect(
      readMore('{"appeal": 3, "part": "street", "elsewhere": {"name": "Avalon"}}', true)?.elsewhere,
    ).toBeNull();
  });

  it('is no reading when the answer is none', () => {
    expect(readMore('I cannot see the image.', true)).toBeNull();
    expect(readMore('{"part": "pool"}', true)).toBeNull();
  });

  it('is read back only by today’s wording', () => {
    const more = { appeal: 3, part: 'pool', in_use: false, elsewhere: null, rule: MORE_RULE };
    expect(moreOf({ description: 'a pool', more })).toEqual(more);
    expect(moreOf({ description: 'a pool', more: { ...more, rule: MORE_RULE - 1 } })).toBeNull();
    expect(moreOf({ description: 'a pool' })).toBeNull();
    expect(moreOf(null)).toBeNull();
  });
});
