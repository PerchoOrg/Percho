import { describe, expect, it } from 'vitest';
import { buildOf, byPhase, isAppPath, latestPerRuntime, parseLog, phaseOf } from './release-status';

describe('latestPerRuntime', () => {
  it('keeps the first (newest) group of each runtime', () => {
    expect(
      latestPerRuntime([
        { group: 'a', runtimeVersion: 'r25' },
        { group: 'b', runtimeVersion: 'r27' },
        { group: 'c', runtimeVersion: 'r25' },
      ]),
    ).toEqual([
      { group: 'a', runtimeVersion: 'r25' },
      { group: 'b', runtimeVersion: 'r27' },
    ]);
  });
});

describe('buildOf', () => {
  it('reads the store build from the end of the message', () => {
    expect(buildOf("phase669: Avensong's closing page reads as the card, scrolls (25)")).toBe('25');
    expect(buildOf('main b0bf23cf whole: phase631 review copy (27) ')).toBe('27');
  });

  it('is null when the message names none', () => {
    expect(buildOf('phase507 empty search')).toBeNull();
    expect(buildOf(null)).toBeNull();
  });
});

describe('isAppPath', () => {
  it('counts the code the phone runs', () => {
    expect(isAppPath('apps/mobile/app/(tabs)/you.tsx')).toBe(true);
    expect(isAppPath('packages/shared/src/priorities.ts')).toBe(true);
    expect(isAppPath('apps/mobile/package.json')).toBe(true);
  });

  it('leaves out what differs on purpose or never ships', () => {
    expect(isAppPath('apps/mobile/app.json')).toBe(false);
    expect(isAppPath('apps/mobile/eas.json')).toBe(false);
    expect(isAppPath('apps/mobile/lib/you/initial.test.ts')).toBe(false);
    expect(isAppPath('apps/mobile/scripts/check.ts')).toBe(false);
    expect(isAppPath('apps/mobile/README.md')).toBe(false);
    expect(isAppPath('apps/web/app/page.tsx')).toBe(false);
  });
});

describe('parseLog', () => {
  it('reads hash, time and subject, and drops merges', () => {
    const text = [
      'fb829e2b\t2026-12-04T09:57:00-08:00\tphase670: You tab with two headings',
      '0e2a60b2\t2026-12-04T09:58:00-08:00\tMerge phase670: You tab',
      '',
    ].join('\n');
    expect(parseLog(text)).toEqual([
      {
        sha: 'fb829e2b',
        at: '2026-12-04T09:57:00-08:00',
        subject: 'phase670: You tab with two headings',
      },
    ]);
  });
});

describe('phaseOf / byPhase', () => {
  it('reads the phase id, sub-phases included', () => {
    expect(phaseOf('phase665.1: in-app feedback')).toBe('phase665.1');
    expect(phaseOf('fix typo')).toBeNull();
  });

  it('gives one line per phase, oldest first, in its first commit’s words', () => {
    const commits = [
      { sha: 'c3', at: '3', subject: 'phase670: DEVLOG' },
      { sha: 'c2', at: '2', subject: 'phase670: You tab with two headings' },
      { sha: 'c1', at: '1', subject: 'phase665.1: in-app feedback' },
      { sha: 'c0', at: '0', subject: 'tidy imports' },
    ];
    expect(byPhase(commits)).toEqual([
      { phase: 'c0', subject: 'tidy imports' },
      { phase: 'phase665.1', subject: 'in-app feedback' },
      { phase: 'phase670', subject: 'You tab with two headings' },
    ]);
  });
});
