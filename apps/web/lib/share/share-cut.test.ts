import { describe, expect, it } from 'vitest';
import {
  GIVE_UP_S,
  cutAnswer,
  cutArgs,
  cutCard,
  endCardHtml,
  markHtml,
  sideCrop,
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

  it('the card says how to get the app, by name', () => {
    const html = endCardHtml(frame, null);
    expect(html).toContain('Feel the neighborhood first, then find your home.');
    expect(html).toContain('Free on the App Store');
    expect(html).toContain('Search &ldquo;Percho&rdquo;');
    expect(html).not.toContain('percho.co');
  });

  it('the card carries the agent, escaped', () => {
    const html = endCardHtml(frame, {
      name: 'A <b> & C',
      brokerage: 'Keller Williams',
      phone: '(404) 555-0100',
      photoUrl: 'https://x/p.jpg?a=1&b=2',
    });
    expect(html).toContain('A &lt;b&gt; &amp; C');
    expect(html).toContain('Keller Williams · (404) 555-0100');
    expect(html).toContain('https://x/p.jpg?a=1&amp;b=2');
  });
});

describe('cutArgs', () => {
  const base = {
    film: 'f.mp4',
    mark: 'm.png',
    card: 'c.png',
    out: 'o.mp4',
    fps: 30,
    durationS: 78,
  };
  it('uses the film sound when it has one', () => {
    const args = cutArgs({ ...base, hasAudio: true });
    expect(args.filter((a) => a === 'anullsrc=r=48000:cl=stereo')).toHaveLength(1);
    expect(args.join(' ')).toContain('[0:a]aresample');
    expect(args.at(-1)).toBe('o.mp4');
  });
  it('gives a silent film silence of its own length', () => {
    const args = cutArgs({ ...base, hasAudio: false });
    expect(args.filter((a) => a === 'anullsrc=r=48000:cl=stereo')).toHaveLength(2);
    expect(args.join(' ')).toContain('[4:a]aresample');
    expect(args).toContain('78');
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
  it('gives the film as it is when the cut failed or nobody answered', () => {
    expect(cutAnswer({ ...requested, status: 'failed' }, at(5))).toEqual({ kind: 'bare' });
    expect(cutAnswer(requested, at(GIVE_UP_S + 1))).toEqual({ kind: 'bare' });
  });
});

describe('cutCard', () => {
  it('changes with anything the card draws', () => {
    const a = { name: 'V', brokerage: 'KW', phone: '1', headshot_url: null };
    expect(cutCard(a)).toBe(cutCard({ ...a }));
    expect(cutCard(a)).not.toBe(cutCard({ ...a, phone: '2' }));
    expect(cutCard(a)).not.toBe(cutCard({ ...a, headshot_url: 'https://x' }));
  });
});
