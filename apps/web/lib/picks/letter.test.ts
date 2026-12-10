import { greetingName, letterNote, letterTitle } from '@percho/shared/picks';
import { describe, expect, it } from 'vitest';

describe('greetingName', () => {
  it('takes a first name, or both first names of a couple', () => {
    expect(greetingName('Marcus Reed')).toBe('Marcus');
    expect(greetingName('Lily & Tom Chen')).toBe('Lily & Tom');
    expect(greetingName('Lily & Tom')).toBe('Lily & Tom');
    expect(greetingName('Priya and Jay Patel')).toBe('Priya and Jay');
    expect(greetingName('  Ana  ')).toBe('Ana');
  });
});

describe('letterTitle / letterNote', () => {
  it('names the client and counts the communities', () => {
    expect(letterTitle('Lily & Tom Chen', 4)).toBe(
      "Lily & Tom, 4 communities I'd love to show you",
    );
    expect(letterTitle('Marcus Reed', 1)).toBe("Marcus, a community I'd love to show you");
  });
  it('greets the client and signs with the agent first name', () => {
    const note = letterNote('Lily & Tom Chen', 'Dana Cole');
    expect(note.startsWith('Hi Lily & Tom,')).toBe(true);
    expect(note.endsWith('— Dana')).toBe(true);
  });
});
