import { describe, expect, it } from 'vitest';
import { cleanOwnLines } from './own-lines';
import { usSpelling } from './us-spelling';

describe('usSpelling', () => {
  it.each([
    ['Play league tennis in the neighbourhood', 'Play league tennis in the neighborhood'],
    ['Neighbours organised the first food festival', 'Neighbors organized the first food festival'],
    [
      'A track for practising turns. Teams practised.',
      'A track for practicing turns. Teams practiced.',
    ],
    ['Practise golf without leaving the tower', 'Practice golf without leaving the tower'],
    ['The old town centre and three city centres', 'The old town center and three city centers'],
    ['a strip centred on each lot line', 'a strip centered on each lot line'],
    ['live theatre at the downtown amphitheatre', 'live theater at the downtown amphitheater'],
    ['in its two-storey fitness centre', 'in its two-story fitness center'],
    ['It is full. Organisers plan more programmes.', 'It is full. Organizers plan more programs.'],
    [
      "each car's make and colour, discoloured water",
      "each car's make and color, discolored water",
    ],
    ['Grey skies set in by late October', 'Gray skies set in by late October'],
    ['Cobb cancelled the plan; airport travellers', 'Cobb canceled the plan; airport travelers'],
    [
      'driving licences, a licence plate, fibre internet',
      'driving licenses, a license plate, fiber internet',
    ],
  ])('%s', (from, to) => expect(usSpelling(from)).toBe(to));

  it.each([
    'Walk to the Fox Theatre or Piedmont Park',
    'Theatre Dublin hosts concerts',
    'Ameris Bank Amphitheatre on Encore Parkway',
    'at the Newnan Centre on Lower Fayetteville Road',
    'circles the homes and Town Centre, with boardwalks',
    'Take the back streets into Harbour Oaks',
    '4615 Greyson Manor Drive, GreyStone Power',
    'tiny organisms light up the water; a cancellation fee; a specialist',
  ])('leaves alone: %s', (text) => expect(usSpelling(text)).toBe(text));

  it('is what a page prints, line and reason', () => {
    const { good } = cleanOwnLines(
      {
        good: [
          {
            line: 'Walk to the town centre',
            why: 'Neighbours can walk there on Main Street.',
            source: 'https://example.org/a',
          },
        ],
      },
      { inPlainWords: true },
    );
    expect(good[0]).toMatchObject({
      line: 'Walk to the town center',
      why: 'Neighbors can walk there on Main Street.',
    });
  });
});
