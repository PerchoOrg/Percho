/**
 * Every job a model does with words runs on the Codex plan (phase1302).
 *
 * Owner 2026-12-25: 「codex 应该做除了照片，声音和渲染以外的需要ai帮助的所有工作」.
 * The audit found research, facts, lines and translation there already, and a
 * handful of jobs with words left on the paid API — some because they were
 * never moved, some because a step run from the admin page runs on Vercel,
 * where there is no Codex.
 *
 * This reads the source: a file that can reach a paid model (it imports one
 * of the two clients, names Google's endpoint, calls `askFromMemory`, or
 * names a paid model or its setting) must be listed below, either as one that
 * is not a job with words, or as one still to move. The second list only gets
 * shorter; when it is empty it goes, and a new job with words on a paid model
 * fails here.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = join(process.cwd(), '..', '..');
const ROOTS = ['apps/web/lib', 'apps/web/app', 'scripts/admin', 'scripts/seedance-worker'];

const REACHES_A_PAID_MODEL = [
  /lib\/ai\/(gemini|claude)(\.js)?'/,
  /from '\.\/(gemini|claude)'/,
  /generativelanguage\.googleapis\.com/,
  /\baskFromMemory\(/,
  /\bGEMINI_[A-Z_]*MODEL\b/,
  /['"](gemini|lyria)-\d/,
];

/** Not a job with words: reading a photograph, a voice, music, or the clients and their ledgers. */
const NOT_WORDS: Record<string, string> = {
  'apps/web/lib/ai/gemini.ts': 'the client',
  'apps/web/lib/ai/prices.ts': 'the price tables',
  'scripts/admin/claude-spend.ts': 'reads the ledger',
  'apps/web/lib/poi/vision-tagger.ts': 'reads a photograph as it comes in',
  'apps/web/lib/poi/tour-orchestrator/curator.ts': 'reads a photograph as it reaches a film',
  'apps/web/lib/poi/subject-box.ts': 'finds a photograph’s subject',
  'apps/web/lib/poi/name-sign.ts': 'finds the frame of a video that reads a name',
  'apps/web/app/api/mobile/agent/voice/route.ts': 'an agent’s voice',
  'apps/web/lib/bgm/lyria.ts': 'music',
  'scripts/admin/generate-bgm.ts': 'music',
  'scripts/admin/bgm-styles.ts': 'listens to a track for a voice or a jolt',
};

/** Jobs with words still on a paid model. None may be added; each goes as it is moved. */
const WORDS_STILL_PAID: Record<string, string> = {
  'apps/web/lib/poi/tour-steps/research.ts':
    'a community’s research on Vercel (Flash), and `askFromMemory`',
  'apps/web/lib/poi/tour-steps/around.ts': 'a place’s sentence on the community’s page',
  'scripts/admin/city-around.ts': 'a place’s sentence and the known places on a city’s page',
  'apps/web/lib/poi/tour-orchestrator/narration.ts': 'narration on Vercel (Neon), a Claude branch',
  'apps/web/lib/cities/ask.ts': 'branches to Gemini and Claude nothing takes any more',
  'apps/web/lib/cities/story.ts': 'the retired city story step (Carbon)',
  'apps/web/lib/poi/tour-steps/city-story.ts': 'the retired city story step (Carbon)',
  'apps/web/lib/poi/film-recut.ts': 'a line said again without a removed place (Flash-Lite)',
  'apps/web/lib/bgm/lyria.ts': 'a track’s title and tags (`describeTrack`)',
  'scripts/admin/rewrite-narration.ts': 'a hand script that names the narration model',
};

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const at = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : sources(at);
    return /\.(ts|tsx|mts)$/.test(e.name) && !/\.test\./.test(e.name) ? [at] : [];
  });
}

describe('jobs with words run on the Codex plan', () => {
  const reaching = ROOTS.flatMap((root) => sources(join(REPO, root)))
    .filter((file) => {
      const text = readFileSync(file, 'utf8');
      return REACHES_A_PAID_MODEL.some((re) => re.test(text));
    })
    .map((file) => relative(REPO, file))
    .sort();

  it('lists every file that can reach a paid model, as not words or as still to move', () => {
    const listed = [
      ...new Set([...Object.keys(NOT_WORDS), ...Object.keys(WORDS_STILL_PAID)]),
    ].sort();
    expect(reaching).toEqual(listed);
  });

  it('has no more jobs with words on a paid model than the audit found', () => {
    expect(Object.keys(WORDS_STILL_PAID).length).toBeLessThanOrEqual(10);
  });
});
