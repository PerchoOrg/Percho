import { describe, expect, it } from 'vitest';
import {
  CUT_MAX_BYTES,
  END_CARD_S,
  GIVE_UP_S,
  agentSharer,
  bodyArgs,
  cutAnswer,
  cutKey,
  cutPath,
  cutQrUrl,
  cutSpans,
  cutVideoKbps,
  endCardHtml,
  endCardTrim,
  joinArgs,
  markHtml,
  oneLine,
  sideCrop,
  soundArgs,
  tailArgs,
} from './share-cut';

const frame = { width: 1080, height: 1576 };
const at = (s: number) => new Date(Date.parse('2026-12-03T01:00:00Z') + s * 1000);
const requested = { status: 'requested' as const, url: null, requested_at: at(0).toISOString() };

describe('sideCrop', () => {
  it('is what a 9:16 fit cuts off each side', () => {
    expect(sideCrop(frame)).toBe(97);
  });
  it('is nothing for a film already 9:16 or narrower', () => {
    expect(sideCrop({ width: 1080, height: 1920 })).toBe(0);
    expect(sideCrop({ width: 720, height: 1920 })).toBe(0);
  });
});

describe('the drawings', () => {
  it('the mark names Percho and no web address', () => {
    const html = markHtml(frame);
    expect(html).toContain('Percho');
    expect(html).not.toContain('percho.co');
    expect(html).toContain('background:transparent');
  });

  it('the mark says Percho twice: in the corner, and large across the middle', () => {
    const html = markHtml(frame);
    expect(html.match(/>Percho</g)).toHaveLength(2);
    expect(html).toContain('top:50%');
  });

  const place = { place: 'Laurel Springs', sub: 'Suwanee, GA' };
  const dana = agentSharer(
    {
      name: 'Dana <Cole>',
      brokerage: 'Keller Williams',
      phone: '678-555-0100',
      headshot_url: null,
      slug: 'dana-cole',
    },
    false,
  );

  it('the card names the place, then says how to get the app — no web address in words', () => {
    const html = endCardHtml(frame, '<svg id="qr"></svg>', { ...place, sharer: null });
    expect(html).toContain('Laurel Springs');
    expect(html).toContain('Suwanee, GA');
    expect(html).toContain('Feel the neighborhood first, then find your home.');
    expect(html).toContain('Free on the App Store');
    expect(html).not.toContain('Scan');
    expect(html).toContain('<svg id="qr"></svg>');
    expect(html).not.toContain('percho.co');
    expect(html).not.toContain('Shared by');
  });

  it('carries the sharer between the place and Percho, their words escaped', () => {
    const html = endCardHtml(frame, '<svg id="qr"></svg>', { ...place, sharer: dana });
    expect(html).toContain('Shared by');
    expect(html).toContain('Dana &lt;Cole&gt;');
    expect(html).toContain('Keller Williams · 678-555-0100');
    expect(html.indexOf('Laurel Springs')).toBeLessThan(html.indexOf('Shared by'));
    expect(html.indexOf('Shared by')).toBeLessThan(html.indexOf('Feel the neighborhood'));
    // No photo: their initials.
    expect(html).toContain('>DC<');
  });

  it("an agent's own Spotlight says so", () => {
    const own = agentSharer(
      {
        name: 'Dana Cole',
        brokerage: null,
        phone: null,
        headshot_url: 'https://x/p.jpg',
        slug: 'd',
      },
      true,
    );
    expect(own.kicker).toBe('Neighborhood Spotlight by');
    expect(own.line).toBeNull();
  });
});

describe('the sharer', () => {
  const agent = { name: 'V', brokerage: 'KW', phone: null, headshot_url: null, slug: 'v' };
  it('is reached by email when they gave no phone', () => {
    expect(agentSharer({ ...agent, email: 'v@x.co' }, false).line).toBe('KW · v@x.co');
    expect(agentSharer({ ...agent, phone: '1', email: 'v@x.co' }, false).line).toBe('KW · 1');
  });
  it("a company's logo is shown whole, not in a circle", () => {
    const who = {
      kicker: 'New homes by',
      name: 'Sales Center',
      line: null,
      photoUrl: null,
      slug: null,
    };
    const html = endCardHtml(
      { width: 1080, height: 1576 },
      '<svg></svg>',
      { place: 'P', sub: null, sharer: { ...who, logo: true } },
      'data:image/png;base64,AA',
    );
    expect(html).toContain('object-fit:contain');
    expect(html).not.toContain('border-radius:50%');
  });
});

describe('oneLine', () => {
  it('keeps a short line at its size and shrinks a long one to fit, to a floor', () => {
    expect(oneLine('KW · 678-555-0100', 60, 4, 3.1)).toBe(4);
    expect(oneLine('Keller Williams · vivzh123@gmail.com', 60, 4, 3.1)).toBe(3.2);
    expect(oneLine('x'.repeat(80), 60, 4, 3.1)).toBe(3.1);
  });
});

describe('the place', () => {
  it('has its picture beside its name when the job hands one over', () => {
    const d = { place: 'Waterside', sub: 'Peachtree Corners, GA', sharer: null };
    const f = { width: 1080, height: 1576 };
    expect(endCardHtml(f, '<svg></svg>', d, null, 'data:image/jpeg;base64,AA')).toContain(
      'src="data:image/jpeg;base64,AA"',
    );
    expect(endCardHtml(f, '<svg></svg>', d)).not.toContain('<img');
  });
});

describe('what a cut is keyed and kept by', () => {
  const details = { place: 'Laurel Springs', sub: 'Suwanee, GA', trimS: 3, sharer: null };
  it('a changed phone is another key', () => {
    const who = { kicker: 'Shared by', name: 'D', line: 'KW · 1', photoUrl: null, slug: 'd' };
    expect(cutKey({ ...details, sharer: who })).not.toBe(
      cutKey({ ...details, sharer: { ...who, line: 'KW · 2' } }),
    );
    expect(cutKey(details)).toBe(cutKey({ ...details }));
  });
  it('one file per film, one more per agent on its card', () => {
    expect(cutPath('abc')).toBe('share-cuts/abc.mp4');
    expect(cutPath('abc', 'agent-1')).toBe('share-cuts/abc/agent-1.mp4');
  });
  it("the code counts an agent's scans apart, inside the source's 40 characters", () => {
    expect(cutQrUrl()).toBe('https://www.percho.co/app?s=video');
    expect(cutQrUrl('dana-cole')).toBe('https://www.percho.co/app?s=video-dana-cole');
    expect(cutQrUrl('x'.repeat(60)).split('s=')[1]).toHaveLength(40);
  });
});

describe('endCardTrim', () => {
  it("is the film's own card and its fade", () => {
    expect(endCardTrim([{ duration_s: 4 }, { duration_s: 3.5, end_card_s: 2.4 }])).toBe(3);
  });
  it('is nothing when no card was recorded', () => {
    expect(endCardTrim([{ duration_s: 4 }])).toBe(0);
    expect(endCardTrim([{ duration_s: 4, end_card_s: 0 }])).toBe(0);
    expect(endCardTrim(null)).toBe(0);
  });
});

describe('the two parts of a cut', () => {
  const base = { film: 'f.mp4', fps: 30, durationS: 78 };
  it("takes the film's own card off the picture; the page's silence is what the card outlasts it by", () => {
    expect(cutSpans(78, 3)).toEqual({ shown: 75, tail: 2 });
    expect(cutSpans(78)).toEqual({ shown: 78, tail: 5 });
  });
  it('never trims more than the card covers', () => {
    expect(cutSpans(78, 30).shown).toBe(73.5);
  });
  it('the body is the film under the mark, picture only', () => {
    const args = bodyArgs({ ...base, mark: 'm.png', out: 'b.mp4', trimS: 3 });
    expect(args[args.indexOf('-filter_complex') + 1]).toContain('[0:v]trim=duration=75,');
    expect(args).toContain('-an');
    expect(args.at(-1)).toBe('b.mp4');
  });
  it("the sound is the film's whole, then silence; a silent film is silence throughout", () => {
    const heard = soundArgs({ ...base, out: 's.m4a', hasAudio: true, trimS: 3 });
    expect(heard.filter((a) => a === 'anullsrc=r=48000:cl=stereo')).toHaveLength(1);
    expect(heard[heard.indexOf('anullsrc=r=48000:cl=stereo') - 2]).toBe('2');
    const silent = soundArgs({ ...base, out: 's.m4a', hasAudio: false });
    expect(silent.filter((a) => a === 'anullsrc=r=48000:cl=stereo')).toHaveLength(2);
    expect(silent).toContain('78');
  });
  it('body and tail are encoded alike, so they join without re-encoding', () => {
    const enc = (args: string[]) => args.slice(args.indexOf('-c:v'), -1).join(' ');
    const body = bodyArgs({ ...base, mark: 'm.png', out: 'b.mp4', trimS: 3 });
    const tail = tailArgs({ ...base, card: 'c.png', out: 't.mp4', trimS: 3 });
    expect(enc(tail)).toBe(enc(body));
    expect(joinArgs({ list: 'l.txt', sound: 's.m4a', out: 'o.mp4' })).toContain('copy');
  });
  it('holds a long film to a bitrate that fits the upload, a short one to 6 Mbit/s', () => {
    const rate = (durationS: number) => {
      const args = bodyArgs({ ...base, mark: 'm.png', out: 'b.mp4', durationS });
      return args[args.indexOf('-maxrate') + 1];
    };
    expect(rate(30)).toBe('6000k');
    expect(rate(118)).toBe('2733k');
  });
});

describe('cutVideoKbps', () => {
  it('keeps picture and sound under CUT_MAX_BYTES at any length', () => {
    for (const s of [20, 60, 78, 118, 180, 300]) {
      const bytes = ((cutVideoKbps(s) + 128) * 1000 * (s + END_CARD_S)) / 8;
      expect(bytes).toBeLessThanOrEqual(CUT_MAX_BYTES);
    }
  });
});

describe('cutAnswer', () => {
  it('hands over a ready cut', () => {
    expect(cutAnswer({ ...requested, status: 'ready', url: 'https://x/c.mp4' }, at(5))).toEqual({
      kind: 'ready',
      url: 'https://x/c.mp4',
    });
  });
  it('waits, never at 0 or 100', () => {
    expect(cutAnswer(requested, at(0))).toEqual({ kind: 'wait', percent: 1 });
    expect(cutAnswer(requested, at(30))).toEqual({ kind: 'wait', percent: 48 });
    expect(cutAnswer(requested, at(90))).toEqual({ kind: 'wait', percent: 95 });
  });
  it('says later — never the film without its mark — when the cut failed or nobody answered', () => {
    expect(cutAnswer({ ...requested, status: 'failed' }, at(5))).toEqual({ kind: 'later' });
    expect(cutAnswer(requested, at(GIVE_UP_S + 1))).toEqual({ kind: 'later' });
  });
});
