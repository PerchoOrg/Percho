import { describe, expect, it } from 'vitest';
import {
  CUT_MAX_BYTES,
  END_CARD_S,
  GIVE_UP_S,
  cutAnswer,
  cutArgs,
  cutVideoKbps,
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

  it('the card says how to get the app — its name and a code, no web address in words', () => {
    const html = endCardHtml(frame, '<svg id="qr"></svg>');
    expect(html).toContain('Feel the neighborhood first, then find your home.');
    expect(html).toContain('Free on the App Store');
    expect(html).toContain('Scan, or search &ldquo;Percho&rdquo;');
    expect(html).toContain('<svg id="qr"></svg>');
    expect(html).not.toContain('percho.co');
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
  it('holds a long film to a bitrate that fits the upload, a short one to 6 Mbit/s', () => {
    const rate = (durationS: number) => {
      const args = cutArgs({ ...base, hasAudio: true, durationS });
      return args[args.indexOf('-maxrate') + 1];
    };
    expect(rate(30)).toBe('6000k');
    expect(rate(118)).toBe('2745k');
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
  it('gives the film as it is when the cut failed or nobody answered', () => {
    expect(cutAnswer({ ...requested, status: 'failed' }, at(5))).toEqual({ kind: 'bare' });
    expect(cutAnswer(requested, at(GIVE_UP_S + 1))).toEqual({ kind: 'bare' });
  });
});
