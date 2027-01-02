import { describe, expect, it } from 'vitest';
import { countyTaxRates } from './county-tax';

const TAX = `GEO_ID|B25103_E001|B25103_M001
0100000US|3100|5
0500000US13121|4033|83
0500000US53033|7000|40
0500000US13007|-666666666|-222222222
620L900US13121|2992|143
`;
const VALUE = `GEO_ID|B25077_E001|B25077_M001
0500000US13121|458800|6100
0500000US13007|120000|9000
620L900US13121|403900|19101
`;

describe('countyTaxRates', () => {
  it('is the tax paid over the value of the home, of counties alone', () => {
    // King County has no value here, and Baker County no tax: neither has a rate.
    expect([...countyTaxRates(TAX, VALUE)]).toEqual([['13121', 0.88]]);
  });
});
