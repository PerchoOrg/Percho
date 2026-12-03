import { ShareVideo } from '@/lib/zod/agent-films';
import { describe, expect, it } from 'vitest';
import { downloadState, uploadArrived } from './stream';

describe('downloadState', () => {
  it('has no url while the file is being made, and says how far', () => {
    expect(
      downloadState({
        result: {
          default: {
            status: 'inprogress',
            url: 'https://customer-x.cloudflarestream.com/abc/downloads/default.mp4',
            percentComplete: 42.4,
          },
        },
      }),
    ).toEqual({ url: null, percent: 42 });
  });

  it('gives the url once ready', () => {
    expect(
      downloadState({
        result: {
          default: { status: 'ready', url: 'https://x/default.mp4', percentComplete: 100 },
        },
      }),
    ).toEqual({ url: 'https://x/default.mp4', percent: 100 });
  });

  it('never reports 100 before the file is ready', () => {
    expect(
      downloadState({ result: { default: { status: 'inprogress', percentComplete: 100 } } }),
    ).toEqual({ url: null, percent: 99 });
  });

  it('reads an answer without a download as not started', () => {
    expect(downloadState({ result: {} })).toEqual({ url: null, percent: 0 });
    expect(downloadState(null)).toEqual({ url: null, percent: 0 });
  });
});

describe('ShareVideo', () => {
  it('takes a community or a city by slug', () => {
    expect(ShareVideo.safeParse({ kind: 'community', slug: 'northbrooke' }).success).toBe(true);
    expect(ShareVideo.safeParse({ kind: 'city', slug: 'suwanee' }).success).toBe(true);
  });

  it('refuses a home and a slug that is not one', () => {
    expect(ShareVideo.safeParse({ kind: 'home', slug: 'abc' }).success).toBe(false);
    expect(ShareVideo.safeParse({ kind: 'city', slug: '../x' }).success).toBe(false);
  });
});

describe('uploadArrived', () => {
  it('counts a file Stream holds, whatever stage it is at', () => {
    expect(uploadArrived('queued')).toBe(true);
    expect(uploadArrived('inprogress')).toBe(true);
    expect(uploadArrived('ready')).toBe(true);
  });

  it('does not count a target nothing was sent to, or a failed file', () => {
    expect(uploadArrived('pendingupload')).toBe(false);
    expect(uploadArrived('error')).toBe(false);
    expect(uploadArrived(null)).toBe(false);
  });
});
