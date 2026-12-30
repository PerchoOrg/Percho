import { describe, expect, it } from 'vitest';
import { buildElsewherePrompt, keptElsewhere, readElsewhere, showsElsewhere } from './elsewhere';

describe('a photograph filed as the community’s own', () => {
  it('shows another place only where the answer says whose', () => {
    const lake = readElsewhere(
      '{"subject": "aerial view of marina", "listed": "no", "signs": "boat slips", "whose": "public", "name": null}',
    );
    expect(lake).toEqual({ kind: 'aerial view of marina', name: null, whose: 'public' });
    expect(showsElsewhere({ elsewhere: lake })).toBe(true);
    const square = readElsewhere('{"subject": "town square", "whose": "town", "name": "Acworth"}');
    expect(square).toEqual({ kind: 'town square', name: 'Acworth', whose: 'town' });
    // Said to be another's and not what: it is another's still.
    expect(readElsewhere('{"whose": "private", "name": "null"}')).toEqual({
      kind: 'private',
      name: null,
      whose: 'private',
    });

    const own = readElsewhere(
      '{"subject": "swimming pool", "listed": "yes", "whose": "community"}',
    );
    expect(own).toEqual({ kind: null, name: null });
    expect(showsElsewhere({ elsewhere: own })).toBe(false);
    const townhomes = readElsewhere(
      '{"subject": "row of townhomes", "whose": "other", "name": "Park Place"}',
    );
    expect(townhomes).toEqual({ kind: 'row of townhomes', name: 'Park Place', whose: 'other' });
    // Asked, and not to be asked again.
    expect(keptElsewhere({ elsewhere: own })).toBeTruthy();
  });

  it('is not judged by no answer', () => {
    expect(readElsewhere('a town square')).toBeNull();
    expect(readElsewhere('{"subject": "a pool"}')).toBeNull();
    expect(readElsewhere('{"whose": "the neighbors"}')).toBeNull();
    expect(showsElsewhere(null)).toBe(false);
  });

  it('is asked beside what the community’s listings name as shared', () => {
    const of = { name: 'Green Summers', city: 'Cumming', state: 'GA' };
    const share = { pool: 0.92, clubhouse: 0.83, tennis: 0.75, playground: 0.75, golf: 0, lake: 0 };
    expect(buildElsewherePrompt({ ...of, sold: { sales: 12, share } })).toContain(
      'Of the last 12 homes sold there, this many listings name as shared: a pool (11), a clubhouse (10), tennis courts (9), a playground (9). None names a golf course, a lake, walking trails.',
    );
    // Two sales say nothing of what is not there.
    for (const sold of [null, { sales: 2, share }])
      expect(buildElsewherePrompt({ ...of, sold })).not.toContain('homes sold there');
  });

  it('is asked with the name of its file, on a page’s picture whose file is named', () => {
    const of = { name: 'Vinings Overlook', city: 'Atlanta', state: 'GA', sold: null };
    const named = buildElsewherePrompt({ ...of, file: 'park-place-smyrna.png' });
    expect(named).toContain('on a web page about Vinings Overlook');
    expect(named).toContain('as the file "park-place-smyrna.png"');
    expect(named).toContain('"private" or "other"');
    // A listing's photograph, and a file that is a number: asked as before.
    for (const file of [undefined, null]) {
      const plain = buildElsewherePrompt({ ...of, file });
      expect(plain).toContain('came with a home for sale in Vinings Overlook');
      expect(plain).not.toMatch(/"other"|file/);
    }
  });
});
