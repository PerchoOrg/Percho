import { describe, expect, it } from 'vitest';
import { isStrongPicture, judgedAsPicture } from './picture-rule';

describe('picture rule (phase1066)', () => {
  it('knows a photo the tagger judged as a picture by its stamp', () => {
    expect(judgedAsPicture({ picture_rule: 2 })).toBe(true);
    expect(judgedAsPicture({ description: 'x' })).toBe(false);
    expect(judgedAsPicture(null)).toBe(false);
    expect(judgedAsPicture({ picture_rule: '2' })).toBe(false);
  });

  it('calls a picture strong only when it was so judged and scored well', () => {
    expect(isStrongPicture({ ai_tags: { picture_rule: 2 }, ai_score: 0.9 })).toBe(true);
    expect(isStrongPicture({ ai_tags: { picture_rule: 2 }, ai_score: 0.7 })).toBe(false);
    // An old score says nothing: the old prompt gave a sushi case 0.95.
    expect(isStrongPicture({ ai_tags: {}, ai_score: 0.95 })).toBe(false);
  });
});
