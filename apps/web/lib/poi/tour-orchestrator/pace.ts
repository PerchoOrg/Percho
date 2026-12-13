/**
 * How fast the narrator speaks, as the planners count it — in one place since
 * phase1025, because the figure had been written into five files with three
 * values and three different accounts of what was measured.
 *
 * Measured on the worker's TTS voice: 2.20, 2.26 and 2.37 words a second on
 * three real lines in Aoede (2026-08-21); 2.0–2.4 across voices (2026-11-15).
 *
 * The two figures below are NOT the same number on purpose — yet. Making them
 * one changes how long every film's lines are given, so it waits for a
 * side-by-side cut.
 */

/**
 * What a line's shots are timed to: a city film's cut (`lib/cities/film.ts`)
 * and the room a community line is given (`line-room.ts`).
 */
export const WORDS_PER_SECOND = 2.3;

/**
 * What a community section's word budget is counted at (`narration.ts`).
 * Lower than the planning pace: budgets built on 2.4 came out about 9% long
 * and two lines ran into each other (owner 2026-08-21: "before the
 * elementary, tts overlaps").
 */
export const NARRATION_WORDS_PER_SECOND = 2.25;
