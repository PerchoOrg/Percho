import { describe, expect, it } from 'vitest';
import { searchAmenities, sharesIn, sharesPrompt, toAsk } from './search-amenities';

describe('searchAmenities', () => {
  it('takes what a quarter of the listings name, where the page asks for half', () => {
    expect(searchAmenities({ pool: 0.25, golf: 0.24, gated: 0.9 }, 40)).toEqual(['gated', 'pool']);
  });

  it('asks for half of a few listings, so one of three is not enough', () => {
    expect(searchAmenities({ pool: 0.33, tennis: 0.67 }, 3)).toEqual(['tennis']);
  });

  it('adds what the community’s own facts say it has', () => {
    expect(searchAmenities({ pool: 0.5 }, 40, ['gated'])).toEqual(['gated', 'pool']);
    expect(searchAmenities({}, 0, ['gated', 'trails'])).toEqual(['gated']);
  });

  it('leaves out the clubhouse and the trails', () => {
    expect(searchAmenities({ clubhouse: 1, trails: 1 }, 40)).toEqual([]);
  });
});

describe('toAsk', () => {
  const facts = [
    { line: 'One gated section is for ages 55+', why: 'It has its own HOA.' },
    { line: 'Swim behind the library', why: 'The park pool costs $4.50.' },
  ];

  it('asks of what the facts speak of and the listings do not name', () => {
    expect(toAsk({ gated: 0.1 }, 40, facts)).toEqual(['gated', 'pool', 'adult']);
  });

  it('does not ask of what the listings already name', () => {
    expect(toAsk({ gated: 0.6, pool: 0.3, adult: 0.25 }, 40, facts)).toEqual([]);
  });

  it('names in the prompt only what it asks', () => {
    const prompt = sharesPrompt({ name: 'Lake', city: 'Suwanee', state: 'GA' }, ['pool'], facts);
    expect(prompt).toContain('- "pool"');
    expect(prompt).not.toContain('- "gated"');
  });
});

describe('sharesIn', () => {
  it('reads what was asked and nothing else', () => {
    expect(sharesIn('```json\n{"has":["pool","golf"]}\n```', ['gated', 'pool'])).toEqual(['pool']);
    expect(sharesIn('{"has":[]}', ['pool'])).toEqual([]);
  });

  it('is null for an answer that is not the JSON asked for', () => {
    expect(sharesIn('none', ['pool'])).toBeNull();
    expect(sharesIn('{"has":"pool"}', ['pool'])).toBeNull();
  });
});
