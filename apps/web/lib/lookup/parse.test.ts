import { addressFromLink, hasLink, looksLikeAddress, lookupInput } from '@percho/shared/lookup';
import { describe, expect, it } from 'vitest';

describe('addressFromLink', () => {
  it('reads a Zillow home link', () => {
    expect(
      addressFromLink(
        'https://www.zillow.com/homedetails/850-Lake-Medlock-Dr-Alpharetta-GA-30005/14567_zpid/',
      ),
    ).toBe('850 Lake Medlock Dr Alpharetta GA 30005');
  });

  it('finds the link inside a pasted message', () => {
    expect(
      addressFromLink(
        'What do you think of this one? https://www.zillow.com/homedetails/5535-Grove-Point-Rd-Johns-Creek-GA-30022/1_zpid/?utm=x',
      ),
    ).toBe('5535 Grove Point Rd Johns Creek GA 30022');
  });

  it('reads a link pasted without its scheme', () => {
    expect(
      addressFromLink('zillow.com/homedetails/850-Lake-Medlock-Dr-Alpharetta-GA-30005/1_zpid/'),
    ).toBe('850 Lake Medlock Dr Alpharetta GA 30005');
  });

  it('reads Redfin, with its city and state', () => {
    expect(
      addressFromLink('https://www.redfin.com/GA/Johns-Creek/5535-Grove-Point-Rd-30022/home/12345'),
    ).toBe('5535 Grove Point Rd, Johns Creek, GA 30022');
  });

  it('reads Realtor.com', () => {
    expect(
      addressFromLink(
        'https://www.realtor.com/realestateandhomes-detail/850-Lake-Medlock-Dr_Alpharetta_GA_30005_M12345-67890',
      ),
    ).toBe('850 Lake Medlock Dr, Alpharetta, GA 30005');
  });

  it('reads Homes.com and Trulia', () => {
    expect(
      addressFromLink('https://www.homes.com/property/850-lake-medlock-dr-alpharetta-ga/abc123/'),
    ).toBe('850 lake medlock dr alpharetta ga');
    expect(
      addressFromLink('https://www.trulia.com/home/850-lake-medlock-dr-alpharetta-ga-30005-14567'),
    ).toBe('850 lake medlock dr alpharetta ga 30005');
  });

  it('gives nothing for a page that is not one home', () => {
    expect(addressFromLink('https://www.zillow.com/alpharetta-ga/')).toBeNull();
    expect(addressFromLink('https://www.redfin.com/city/33537/GA/Johns-Creek')).toBeNull();
    expect(addressFromLink('https://example.com/850-Lake-Medlock-Dr')).toBeNull();
    expect(addressFromLink('850 Lake Medlock Dr')).toBeNull();
  });
});

describe('looksLikeAddress', () => {
  it('is a house number and a street', () => {
    expect(looksLikeAddress('850 lake medlock')).toBe(true);
    expect(looksLikeAddress('5535 Grove Point Rd')).toBe(true);
    expect(looksLikeAddress('12B Main St')).toBe(true);
  });

  it('is not a ZIP, a name or a number alone', () => {
    expect(looksLikeAddress('30005')).toBe(false);
    expect(looksLikeAddress('Medlock Bridge')).toBe(false);
    expect(looksLikeAddress('850')).toBe(false);
    expect(looksLikeAddress('400 1')).toBe(false);
  });
});

describe('hasLink', () => {
  it('tells a link from words, whether or not the link is a home', () => {
    expect(hasLink('https://www.zillow.com/alpharetta-ga/')).toBe(true);
    expect(
      hasLink('look at zillow.com/homedetails/850-Lake-Medlock-Dr-Alpharetta-GA-30005/1_zpid/'),
    ).toBe(true);
    expect(hasLink('850 Lake Medlock Dr')).toBe(false);
    expect(hasLink('Medlock Bridge')).toBe(false);
  });
});

describe('lookupInput', () => {
  it('prefers the link, and says so', () => {
    expect(
      lookupInput(
        'https://www.zillow.com/homedetails/850-Lake-Medlock-Dr-Alpharetta-GA-30005/1_zpid/',
      ),
    ).toEqual({
      address: '850 Lake Medlock Dr Alpharetta GA 30005',
      fromLink: true,
    });
  });

  it('takes typed words that read as an address', () => {
    expect(lookupInput('  850   Lake Medlock Dr ')).toEqual({
      address: '850 Lake Medlock Dr',
      fromLink: false,
    });
  });

  it('gives nothing for a link it cannot read or words that are not an address', () => {
    expect(lookupInput('https://www.zillow.com/alpharetta-ga/')).toBeNull();
    expect(lookupInput('Seven Oaks')).toBeNull();
  });
});
