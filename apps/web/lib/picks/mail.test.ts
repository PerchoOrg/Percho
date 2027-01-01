import { describe, expect, it } from 'vitest';
import { agentMail, answersMail, clientMail, homeLine, homesByPlace, wherePhrase } from './mail';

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
    expect(m.text).toContain('open Percho, then Agent → Lily & Tom Chen.');
    expect(m.text).toContain('They are not sent until you do.');
  });

  it('speaks of no budget where the list names none', () => {
    const p = { clientName: 'Lily', title: 'Suwanee', homes: [home] };
    expect(agentMail(p).text).toContain('listed in budget');
    expect(agentMail({ ...p, any: true }).text).not.toContain('budget');
  });
});

describe('answersMail', () => {
  it('lists what was liked, what is a maybe and what was passed with its reason and note', () => {
    const m = answersMail({
      clientName: 'Lily & Tom Chen',
      title: 'Lily & Tom, 4 communities I would love to show you',
      url: 'https://www.percho.co/p/abc234defg',
      answers: [
        { name: 'Harvest Park', verdict: 'like', note: 'Love the green' },
        { name: 'Village Grove', verdict: 'maybe' },
        { name: 'Wild Timber', verdict: 'pass', reason: 'Too far' },
        { name: 'Edinburgh', verdict: null },
      ],
    });
    expect(m.subject).toBe('Lily & Tom Chen sent you their shortlist');
    expect(m.text).toContain('Liked (1)\n· Harvest Park — "Love the green"');
    expect(m.text).toContain('Maybe (1)\n· Village Grove');
    expect(m.text).toContain('Not for them (1)\n· Wild Timber — Too far');
    expect(m.text).toContain('No answer yet (1)\n· Edinburgh');
    // The client's own link: the agent may pass this mail on (phase1122).
    expect(m.text).toContain('https://www.percho.co/p/abc234defg\n');
  });

  it('leaves out a heading with nothing under it', () => {
    const m = answersMail({
      clientName: 'Marcus',
      title: 't',
      url: 'u',
      answers: [{ name: 'Harvest Park', verdict: 'like' }],
    });
    expect(m.text).not.toContain('Maybe');
    expect(m.text).not.toContain('Not for them');
  });
});

const hill = {
  id: 'c-hill',
  slug: 'hillbrooke',
  name: 'Hillbrooke',
  place: 'Johns Creek, GA',
  cover: 'https://x/hill.jpg',
  figures: '$610K–$750K · A+ schools · 10 min to GA-400',
  inBudget: 3,
};
const hillHome = {
  price: 565000,
  beds: 4,
  baths: 3,
  address: '5325 Hillgate Crossing',
  community: 'Hillbrooke',
  communityId: 'c-hill',
};

describe('wherePhrase', () => {
  it('names one or two places, counts more', () => {
    expect(wherePhrase(['Hillbrooke'])).toBe('in Hillbrooke');
    expect(wherePhrase(['Hillbrooke', 'Windward', 'Hillbrooke'])).toBe(
      'in Hillbrooke and Windward',
    );
    expect(wherePhrase(['A', 'B', 'C'])).toBe('in 3 of your communities');
    expect(wherePhrase([])).toBe('in your picks');
  });
});

describe('homesByPlace', () => {
  it('puts homes under their community, unknown ones by name last', () => {
    const g = homesByPlace([{ ...home, communityId: 'c-hp' }, hillHome], [hill]);
    expect(g.map((x) => [x.name, x.homes.length, x.place?.id ?? null])).toEqual([
      ['Hillbrooke', 1, 'c-hill'],
      ['Harvest Park', 1, null],
    ]);
  });
});

describe('clientMail', () => {
  const base = {
    agentName: 'Dana Cole',
    agentBrokerage: 'Keller Williams',
    title: 'Suwanee under $750K',
    site: 'https://www.percho.co',
    listPath: '/p/abc',
    source: 'picks-email-dana',
    stopUrl: 'https://www.percho.co/api/picks/unfollow?token=t',
  };

  it('names where the homes are, links the list, says how to stop', () => {
    const m = clientMail({ ...base, homes: [home] });
    expect(m.subject).toBe('A new home in Harvest Park');
    expect(m.text).toContain('https://www.percho.co/go?to=%2Fp%2Fabc&s=picks-email-dana');
    expect(m.text).toContain('Reply to this email to reach Dana Cole.');
    expect(m.text).toContain('unfollow?token=t');
    expect(m.html).toContain('unfollow?token=t');
  });

  it('speaks of no budget where the list names none', () => {
    const p = { ...base, title: 'Suwanee', homes: [home] };
    expect(clientMail(p).text).toContain('in your budget');
    const any = clientMail({ ...p, any: true });
    expect(`${any.text}${any.html}`).not.toContain('budget');
  });

  it('draws each community with its cover, figures and a link to its card', () => {
    const m = clientMail({
      ...base,
      homes: [hillHome, { ...hillHome, price: 585000 }],
      places: [hill],
    });
    expect(m.subject).toBe('2 new homes in Hillbrooke');
    expect(m.html).toContain('https://x/hill.jpg');
    expect(m.html).toContain('10 min to GA-400');
    expect(m.html).toContain('3 for sale in your budget · 2 new');
    expect(m.html).toContain(
      'https://www.percho.co/go?to=%2Fp%2Fabc%23hillbrooke&amp;s=picks-email-dana',
    );
    expect(m.text).toContain(
      'See Hillbrooke and its tour: https://www.percho.co/go?to=%2Fp%2Fabc%23hillbrooke&s=picks-email-dana',
    );
  });

  it('links each home to its page, never leaving the address bare', () => {
    const m = clientMail({
      ...base,
      homes: [
        { ...hillHome, path: '/v/fmls/123' },
        { ...hillHome, address: '1 Other Way' },
      ],
      places: [hill],
    });
    expect(m.html).toContain(
      'href="https://www.percho.co/go?to=%2Fv%2Ffmls%2F123&amp;s=picks-email-dana"',
    );
    // A home without a page goes to its community's card on the list.
    expect(m.html.split('to=%2Fp%2Fabc%23hillbrooke&amp;').length - 1).toBe(4);
    expect(m.html).toContain('address=no');
    expect(m.text).toContain(
      '5325 Hillgate Crossing — 4 bd · 3 ba: https://www.percho.co/go?to=%2Fv%2Ffmls%2F123&s=picks-email-dana',
    );
  });

  it('sends the app button and Stop straight, everything else by way of /go', () => {
    const m = clientMail({ ...base, homes: [hillHome], places: [hill] });
    const hrefs = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1] ?? '');
    for (const h of hrefs) {
      expect(
        h.startsWith('https://www.percho.co/go?to=') ||
          h === 'https://www.percho.co/app?s=picks-email-dana' ||
          h.includes('unfollow'),
      ).toBe(true);
    }
  });

  it('ends with the logo, the vision and the app, counted', () => {
    const m = clientMail({ ...base, homes: [hillHome], places: [hill] });
    expect(m.html).toContain('https://www.percho.co/site/icon.png');
    expect(m.html).toContain('Live there before you move there.');
    expect(m.html).toContain('href="https://www.percho.co/app?s=picks-email-dana"');
    expect(m.text).toContain('https://www.percho.co/app?s=picks-email-dana');
  });

  it('escapes what people typed', () => {
    const m = clientMail({ ...base, title: '<b>Mine</b>', homes: [home] });
    expect(m.html).not.toContain('<b>Mine</b>');
    expect(m.html).toContain('&lt;b&gt;Mine&lt;/b&gt;');
  });
});
