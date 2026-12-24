import { sha } from '@/lib/lang/film';
import { communityLines } from '@/lib/lang/lines';
import type { CommunityFacts, CommunityProfile } from '@percho/shared/community-profile';
import { describe, expect, it } from 'vitest';
import { sayFacts } from './facts';

const facts: CommunityFacts = {
  good: [
    {
      line: 'Private 200-acre lake',
      why: 'Homeowners can  sail and fish on it.',
      source: 'https://www.windwardhomesga.com/lake',
    },
  ],
  watch: [{ line: 'Some homes have two HOA bills', why: 'Two associations.', source: 'material' }],
};

describe('sayFacts', () => {
  it('finds a line under the words the translation job listed it by', () => {
    // The job's own list, so a change to how it writes a line is caught here.
    const listed = communityLines({ facts } as CommunityProfile);
    const said = new Map(listed.map((line) => [sha(line), `zh:${line}`]));
    const zh = sayFacts(facts, 'zh', said);
    expect(zh.good[0]?.line).toBe('zh:Private 200-acre lake');
    expect(zh.good[0]?.why).toBe('zh:Homeowners can sail and fish on it.');
    expect(zh.watch[0]?.line).toBe('zh:Some homes have two HOA bills');
  });

  it('keeps the English of a line not translated yet, and where each is from', () => {
    const said = new Map([[sha('Private 200-acre lake'), '200 英亩私家湖']]);
    const zh = sayFacts(facts, 'zh', said);
    expect(zh.good[0]?.line).toBe('200 英亩私家湖');
    expect(zh.watch[0]?.line).toBe('Some homes have two HOA bills');
    expect(zh.good[0]?.source).toBe('https://www.windwardhomesga.com/lake');
    expect(zh.watch[0]?.source).toBe('material');
  });
});
