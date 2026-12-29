/**
 * The names a city's neighbourhood is looked up under in the feed (phase866):
 * research said "White Columns Country Club", FMLS files it "White Columns".
 */
import { describe, expect, it } from 'vitest';
import { developmentName, subdivisionNames } from './city-homes';

describe('subdivisionNames', () => {
  it('tries the name as given, then without a club suffix', () => {
    expect(subdivisionNames('White Columns Country Club')).toEqual([
      'White Columns Country Club',
      'White Columns',
    ]);
    expect(subdivisionNames('St. Ives Golf & Country Club')).toEqual([
      'St. Ives Golf & Country Club',
      'St. Ives',
    ]);
    expect(subdivisionNames('Crooked Creek Subdivision')).toEqual([
      'Crooked Creek Subdivision',
      'Crooked Creek',
    ]);
  });

  it('leaves a plain name alone', () => {
    expect(subdivisionNames('Martin’s Landing')).toEqual(['Martin’s Landing']);
    expect(subdivisionNames('Country Club')).toEqual(['Country Club']);
  });
});

describe('developmentName (phase1462)', () => {
  it('is the name a buyer uses, without its builder', () => {
    expect(developmentName('Arborstone by Tri Pointe Homes', 'service')).toBe('Arborstone');
    expect(developmentName('KB Home Camas Ridge', 'service')).toBe('Camas Ridge');
    expect(developmentName('Rêve59 by MSR Communities', 'service')).toBe('Rêve59');
    expect(developmentName('Cambridge Townhomes', 'condominium_complex')).toBe(
      'Cambridge Townhomes',
    );
    expect(developmentName('Sonoma Villero Condominiums', 'condominium_complex')).toBe(
      'Sonoma Villero',
    );
    expect(developmentName('220 Towns at Canyon Park', 'service')).toBe('220 Towns at Canyon Park');
  });

  it('is no office and no building of flats to rent', () => {
    for (const [name, type] of [
      ['Harbour Homes', 'service'],
      ['Century Communities - Washington', 'real_estate_agency'],
      ['T-Square Properties', 'service'],
      ['TMG Property Management', 'service'],
      ['Emerald Crest Apartments', 'condominium_complex'],
      ['The Villas at Beardslee', 'apartment_complex'],
      ['Keller Williams Realty Bothell', 'real_estate_agency'],
      ['Cloverleaf Tiny Home Village', 'service'],
      ['Plymouth Housing', 'non_profit_organization'],
    ] as const) {
      expect(developmentName(name, type), name).toBeNull();
    }
  });

  it('is no home for the old (phase1464)', () => {
    const health = ['point_of_interest', 'health', 'service', 'establishment'];
    expect(developmentName('Aljoya Mercer Island', 'service', health)).toBeNull();
    expect(developmentName('Covenant Living at the Shores', 'service', health)).toBeNull();
    expect(developmentName('Aegis Living Mercer Island', 'health')).toBeNull();
    expect(developmentName('Brookdale Senior Community', 'service')).toBeNull();
    expect(developmentName('Evergreen Townhomes', 'service', ['service', 'establishment'])).toBe(
      'Evergreen Townhomes',
    );
  });
});
