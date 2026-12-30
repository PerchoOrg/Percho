import { describe, expect, it } from 'vitest';
import { type CityRunSaid, saidOfPlaces } from './said';

const run = (over: Partial<CityRunSaid>): CityRunSaid => ({
  agents: {},
  resolved: [],
  lines: [],
  ...over,
});
const place = (id: string, name: string, googleId: string | null = `g-${id}`) => ({
  id,
  name,
  googleId,
});
const research = (parsed: unknown) => ({ gemini_a: { parsed } });

describe('saidOfPlaces', () => {
  it('reads what each list says of a place called exactly that, the newest run first', () => {
    const said = saidOfPlaces(
      [
        run({
          agents: research({
            known: [{ name: 'Pike Place Market', highlight: 'A farmers market.' }],
            highlights: [{ name: 'PIKE PLACE MARKET', fact: 'Farmers sell to shoppers.' }],
          }),
        }),
        run({ agents: research({ pois: [{ name: 'Pike Place Market', why: 'Older words.' }] }) }),
      ],
      [place('a', 'Pike Place Market')],
      'Seattle',
    );
    expect(said.get('a')).toEqual([
      'A farmers market.',
      'Farmers sell to shoppers.',
      'Older words.',
    ]);
  });

  it('does not give a place what is said of one whose name it begins with', () => {
    const said = saidOfPlaces(
      [run({ agents: research({ highlights: [{ name: 'Lake Hills', fact: 'Ramblers.' }] }) })],
      [place('a', 'Lake Hills Greenbelt')],
      'Bellevue',
    );
    expect(said.size).toBe(0);
  });

  it('takes a name that begins like the place’s only where the map put it there', () => {
    const agents = research({
      highlights: [
        { name: 'Chateau Ste. Michelle', fact: 'Tours and tastings.' },
        { name: 'Edmonds Farmers Market', fact: 'Stalls on Saturdays.' },
      ],
    });
    const places = [place('w', 'Chateau Ste. Michelle Winery'), place('c', 'Rusty Pelican Cafe')];
    expect(saidOfPlaces([run({ agents })], places, 'Woodinville').size).toBe(0);
    const resolved = [
      { place_id: 'g-w', why: 'Tours and tastings.' },
      { place_id: 'g-c', why: 'Stalls on Saturdays.' },
    ];
    const said = saidOfPlaces([run({ agents, resolved })], places, 'Woodinville');
    expect([...said]).toEqual([['w', ['Tours and tastings.']]]);
  });

  it('gives nothing to two places of one name, unless the map tells them apart', () => {
    const agents = research({
      highlights: [{ name: 'Edmonds Ferry Terminal', fact: 'Boats to Kingston.' }],
      known: [{ name: 'Edmonds', highlight: 'A waterfront.' }],
    });
    const said = saidOfPlaces(
      [run({ agents, resolved: [{ place_id: 'g-dock', why: 'Boats to Kingston.' }] })],
      [place('dock', 'Edmonds'), place('station', 'Edmonds')],
      'Edmonds',
    );
    expect([...said]).toEqual([['dock', ['Boats to Kingston.']]]);
  });

  it('takes from a film’s line the sentence that names the place, and none for the city’s own name', () => {
    const said = saidOfPlaces(
      [
        run({
          lines: [
            { say: 'Seattle has hills. At Gas Works Park, towers stand by the lake. Trains run.' },
            { say: 'In Seattle, you can walk.' },
          ],
        }),
      ],
      [place('a', 'Gas Works Park'), place('b', 'Seattle')],
      'Seattle',
    );
    expect([...said]).toEqual([['a', ['At Gas Works Park, towers stand by the lake.']]]);
  });
});
