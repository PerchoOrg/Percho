/**
 * A box being written in on a page that scrolls, a note and its Save button:
 * how much of it is still out of sight under the keyboard.
 *
 * Android scrolls the line being typed above the keyboard and stops there, so
 * the button that saves the note was out of sight; the iPhone does not scroll
 * at all (phase1646). The page scrolls on by what this answers
 * (`hooks/use-above-keyboard.ts`).
 */

/** Air between the Save button and the keyboard. */
export const NOTE_CLEAR = 12;
/** The page draws itself above the keyboard before the box is measured. */
export const NOTE_SETTLE_MS = 120;

/**
 * @param boxTop    The box's top in the window.
 * @param boxHeight Its height, the Save button included.
 * @param end       Where the page is covered from: the keyboard's top in the
 *                  window, or that of a bar standing on the keyboard.
 * @returns How far the page has to scroll on; 0 when the box is clear.
 */
export function noteUnderKeyboard(
	boxTop: number,
	boxHeight: number,
	end: number,
): number {
	return Math.max(0, Math.ceil(boxTop + boxHeight + NOTE_CLEAR - end));
}
