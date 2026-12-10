import { describe, expect, it } from 'vitest';
import { agentMail, clientMail, homeLine } from './mail';

const home = {
  price: 539000,
  beds: 4,
  baths: 4,
  address: '3488 Reaping Ridge',
  community: 'Harvest Park',
};

describe('homeLine', () => {
  it('says price, place, address and rooms', () => {
    expect(homeLine(home)).toBe('$539,000 — Harvest Park — 3488 Reaping Ridge — 4 bd · 4 ba');
    expect(homeLine({ ...home, price: null, beds: null, baths: null, address: null })).toBe(
      'Price on request — Harvest Park',
    );
  });
});

describe('agentMail', () => {
  it('names the client and says nothing is sent until the agent sends it', () => {
    const m = agentMail({
      clientName: 'Lily & Tom Chen',
      title: 'Suwanee under $750K',
      homes: [home, home],
    });
    expect(m.subject).toBe('2 new homes for Lily & Tom Chen');
    expect(m.text).toContain('You → Community Picks → Lily & Tom Chen');
    expect(m.text).toContain('They are not sent until you do.');
  });
});

describe('clientMail', () => {
  it('links the list, names the agent and says how to stop', () => {
    const m = clientMail({
      agentName: 'Dana Cole',
      title: 'Suwanee under $750K',
      homes: [home],
      url: 'https://www.percho.co/p/abc',
      stopUrl: 'https://www.percho.co/api/picks/unfollow?token=t',
    });
    expect(m.subject).toBe('New in your picks: a home in Harvest Park');
    expect(m.text).toContain('https://www.percho.co/p/abc');
    expect(m.text).toContain('Reply to this email to reach Dana Cole.');
    expect(m.text).toContain('unfollow?token=t');
  });
});
