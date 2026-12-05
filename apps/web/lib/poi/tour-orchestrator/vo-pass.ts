/**
 * Narration draft checks — the pace of the Curator's per-photo lines and the
 * school-assignment guard on them.
 *
 * This file used to hold the VO Pass too: a model call that rewrote the
 * Curator's lines into one script. Nothing ever voiced its output — the spoken
 * script is written by `narration.ts` from the finished cut — so the call was
 * paid two to four times a run for lines only the word count below read
 * (removed phase707).
 */

import type { GuardedClip } from './guard';
import { findSchoolAssignment } from './school-language';

/** Spoken pace bounds for the whole script (spec §7). */
export const WORDS_PER_SECOND_MIN = 2.1;
export const WORDS_PER_SECOND_MAX = 2.6;
/** The rate a single line must fit its own clip at. */
const WORDS_PER_SECOND_FIT = 2.4;

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

export interface NarrationStats {
  /** Words across every clip that carries a line. */
  words: number;
  /** Summed duration of the clips that carry narration. */
  spokenSeconds: number;
  /** Whole-film pace, words per second of narrated time. 0 when silent. */
  rate: number;
  withinRange: boolean;
  /** Clips whose line cannot be read inside its own duration at 2.4 w/s. */
  overlong: Array<{ sort_order: number; words: number; maxWords: number }>;
}

export function narrationStats(clips: GuardedClip[]): NarrationStats {
  let words = 0;
  let spokenSeconds = 0;
  const overlong: NarrationStats['overlong'] = [];
  for (const c of clips) {
    const n = countWords(c.vo_line);
    if (n === 0) continue;
    words += n;
    spokenSeconds += c.duration_s;
    const maxWords = Math.floor(c.duration_s * WORDS_PER_SECOND_FIT);
    if (n > maxWords) overlong.push({ sort_order: c.sort_order, words: n, maxWords });
  }
  const rate = spokenSeconds > 0 ? words / spokenSeconds : 0;
  return {
    words,
    spokenSeconds,
    rate,
    withinRange: rate >= WORDS_PER_SECOND_MIN && rate <= WORDS_PER_SECOND_MAX,
    overlong,
  };
}

/** Belt and braces: nothing leaves the pipeline carrying assignment phrasing. */
export function assertNoSchoolAssignment(clips: GuardedClip[]): void {
  for (const c of clips) {
    const codes = findSchoolAssignment(c.vo_line);
    if (codes.length > 0) {
      throw new Error(
        `school assignment phrasing survived into clip ${c.sort_order}: ${codes.join(', ')}`,
      );
    }
  }
}
