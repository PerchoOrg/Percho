import { describe, expect, it } from 'vitest';
import { areaLinks } from './area-links';

describe("an area's links", () => {
  it('are its planning body, then the listed sites its facts are from', () => {
    expect(
      areaLinks({ website: 'https://www.psrc.org/' }, [
        'https://www.soundtransit.org/ride-with-us/how-to-pay/fares',
        'https://apps.wsdot.wa.gov/ferries/fares',
        'https://www.soundtransit.org/system-expansion',
        'https://dor.wa.gov/taxes-rates/sales-use-tax-rates',
        'https://www.kuow.org/stories/a-story',
      ]),
    ).toEqual([
      { group: 'Area', label: 'Regional planning', url: 'https://www.psrc.org/' },
      { group: 'Getting around', label: 'Sound Transit', url: 'https://www.soundtransit.org/' },
      { group: 'Getting around', label: 'WSDOT', url: 'https://wsdot.wa.gov/' },
      { group: 'Costs', label: 'Washington Revenue', url: 'https://dor.wa.gov/' },
    ]);
  });

  it('offer a site only to an area whose page cites it', () => {
    const links = areaLinks({ website: null }, [
      'https://www.itsmarta.com/railline-schedules.aspx',
    ]);
    expect(links.map((l) => l.label)).toEqual(['MARTA']);
  });

  it('are none for an area with no website and no such source', () => {
    expect(areaLinks({ website: null }, [])).toEqual([]);
    // A host that only ends like a listed one, a source that is no address, a site not https.
    expect(
      areaLinks({ website: 'http://example.org' }, ['https://notdor.wa.gov.example.com/', 'NOAA']),
    ).toEqual([]);
  });
});
