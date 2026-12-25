/**
 * What tells one wording of a prompt from another (phase1302): a short hash of
 * its text, built for a fixed sample place, whatever its line breaks and
 * capitals. `versions.ts` keeps the key of each version; `versions.test.ts`
 * holds the newest to the prompt asked today.
 *
 * A community's research has its own (`promptKey`, phase1297), read off the
 * prompt a run stored from "STEP 1" on, where the community is no longer
 * named. Node only.
 */
import { createHash } from 'node:crypto';

export function wordingKey(...prompts: string[]): string {
  return createHash('sha1')
    .update(prompts.join('\n\n').replace(/\s+/g, ' ').toLowerCase())
    .digest('hex')
    .slice(0, 7);
}
