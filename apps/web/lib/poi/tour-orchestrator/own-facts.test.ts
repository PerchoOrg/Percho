import { describe, expect, it } from 'vitest';
import { type OwnFact, factsForFilm, isToCome, renderOwnFacts, widened } from './own-facts';

const fact = (side: OwnFact['side'], line: string, why: string): OwnFact => ({
  side,
  line,
  why,
  source: 'https://hoa.org',
});
const team = fact(
  'good',
  'Swim for the BridgeMill Barracudas',
  'Club members ages 5–18 can compete from mid-May through June.',
);
const sidewalk = fact(
  'good',
  'A sidewalk to Bells Ferry Road got the OK',
  'In June 2025 the county approved a five-foot-wide sidewalk along Steels Bridge Road.',
);
const docks = fact(
  'watch',
  'You can’t put a dock anywhere you like',
  'The Army Corps only permits docks in designated stretches of shoreline.',
);
const dues = fact(
  'watch',
  'HOA dues can rise 20% without a vote',
  'The board needs approval from a majority of members only past 20%.',
);

describe('factsForFilm', () => {
  it('leaves out what is still to come, and keeps a rule that permits or needs approval', () => {
    expect(isToCome(sidewalk)).toBe(true);
    expect(
      isToCome(fact('watch', 'Bells Ferry Road has bridge work underway', 'A 2025 project.')),
    ).toBe(true);
    expect(isToCome(fact('watch', 'Cedarcrest Road could grow to four lanes', 'A plan.'))).toBe(
      true,
    );
    expect(factsForFilm([team, sidewalk, docks, dues])).toEqual([team, docks, dues]);
  });

  it('gives each an id and its side', () => {
    expect(renderOwnFacts([team, docks])).toBe(
      `  [c1] + ${team.line}. ${team.why}\n  [c2] − ${docks.line}. ${docks.why}`,
    );
  });
});

describe('widened', () => {
  it('names whom a fact is so for when the line says it of everyone', () => {
    expect(widened('Kids here swim for the Barracudas every June.', team)).toBe(
      'its members, as the fact says',
    );
    expect(widened('Join the club and your kids can swim for the Barracudas.', team)).toBeNull();
    expect(widened('The pool costs extra, and so does its swim team.', team)).toBeNull();
  });

  it('does not take joining a trail for joining a club', () => {
    const ramp = fact(
      'good',
      'Bike the Beltline to Krog Street Tunnel',
      'Take the ramp on Delmar to join the trail north.',
    );
    expect(widened('Take your bike to Delmar and ride north.', ramp)).toBeNull();
  });

  it('keeps "some homes" some', () => {
    const lake = fact('good', 'Some homes back onto the lake', 'One section has docks.');
    expect(widened('Every yard here ends at the water.', lake)).toBe('some homes, not all');
    expect(widened('Some yards here end at the water.', lake)).toBeNull();
    expect(widened('You cannot swim in either lake.', docks)).toBeNull();
  });
});
