import { describe, expect, it } from 'vitest';
import { keptElsewhere, readElsewhere, showsElsewhere } from './elsewhere';

describe('a photograph filed as the community’s own', () => {
  it('shows another place only where the answer names what kind', () => {
    const town = readElsewhere('{"elsewhere": {"kind": "town square", "name": "Acworth"}}');
    expect(town).toEqual({ kind: 'town square', name: 'Acworth' });
    expect(showsElsewhere({ elsewhere: town })).toBe(true);
    const own = readElsewhere('{"elsewhere": null}');
    expect(own).toEqual({ kind: null, name: null });
    expect(showsElsewhere({ elsewhere: own })).toBe(false);
    // Asked, and not to be asked again.
    expect(keptElsewhere({ elsewhere: own })).toBeTruthy();
  });

  it('is not judged by no answer', () => {
    expect(readElsewhere('a town square')).toBeNull();
    expect(showsElsewhere(null)).toBe(false);
  });
});
