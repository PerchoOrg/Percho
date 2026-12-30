import { wordsOf } from '@/app/review/words';
import { KINDS } from '@/lib/basic-cards/photos';
import { describe, expect, it } from 'vitest';
import { typedPattern } from './basic-cards';

describe('basic cards on /review', () => {
  it('looks a name up without the letters the filter reads as its own', () => {
    expect(typedPattern('Windward')).toBe('*Windward*');
    expect(typedPattern('St. Ives, (GA)')).toBe('*St* Ives* *GA**');
  });

  it('has a Chinese word for every kind of photograph', () => {
    for (const k of KINDS) expect(wordsOf('zh').basicKind(k)).not.toBe(k);
  });
});
