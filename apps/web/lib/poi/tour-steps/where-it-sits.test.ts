import { describe, expect, it } from 'vitest';
import { whereBlock } from '../tour-orchestrator/told-script';
import { heldByName, sitsOf } from './where-it-sits';

const research = (parsed: unknown) => ({ agent_research: { agents: { gemini_a: { parsed } } } });

describe('where a community sits, for its film', () => {
  it('reads the sentence and the names of a research that has them', () => {
    expect(
      sitsOf(
        research({
          sits: ' Fox Hills is in southeast Cobb County. ',
          farther: [{ name: 'Marietta Square', what: 'The square.' }, { name: ' ' }, null],
        }),
      ),
    ).toEqual({ sits: 'Fox Hills is in southeast Cobb County.', farther: ['Marietta Square'] });
  });

  it('has nothing for a research asked before version 8', () => {
    expect(sitsOf(research({ pois: [{ name: 'Mill' }] }))).toBeNull();
    expect(sitsOf(research({ sits: '' }))).toBeNull();
    expect(sitsOf({})).toBeNull();
  });

  it('takes the nearest place of a name, and none from another town', () => {
    const centre = { lat: 34.09, lng: -84.17 };
    const held = heldByName(
      ['Town Center Park', 'Halcyon', 'City Hall'],
      [
        { name: 'Town Center Park', lat: 34.05, lng: -84.07 },
        { name: 'Town Center Park', lat: 33.4, lng: -84.6 },
        { name: 'halcyon', lat: 34.1, lng: -84.22 },
        // The same name four hundred miles off.
        { name: 'City Hall', lat: 30.3, lng: -81.6 },
      ],
      centre,
    );
    expect(held.get('Town Center Park')?.lat).toBe(34.05);
    expect(held.has('Halcyon')).toBe(true);
    expect(held.has('City Hall')).toBe(false);
  });

  it('gives the writer miles only for a place we hold', () => {
    const block = whereBlock({
      sits: 'It is on the Forsyth County side.',
      places: [
        { name: 'Halcyon', miles: 5 },
        { name: 'Avalon', miles: null },
      ],
    });
    expect(block).toContain('It is on the Forsyth County side.');
    expect(block).toContain('Halcyon: about 5 miles by road');
    expect(block).toMatch(/\n {2}Avalon\n/);
    expect(whereBlock(undefined)).toBe('');
  });
});
