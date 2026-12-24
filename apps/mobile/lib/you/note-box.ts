/**
 * A note being written on a page of picks, on Android: how much of its box —
 * the lines and the Save button under them — is still under the keyboard.
 *
 * Android scrolls the line being typed above the keyboard and stops there, so
 * the button that saves the note was out of sight. The page scrolls on by
 * what this answers (`app/picks/[code].tsx`).
 */

/** Air between the Save button and the keyboard. */
export const NOTE_CLEAR = 12;
/** The page draws itself above the keyboard before the box is measured. */
export const NOTE_SETTLE_MS = 120;

/**
 * @param boxTop    The box's top in the window.
 * @param boxHeight Its height, the Save button included.
 * @param keyboardTop The keyboard's top in the window.
 * @returns How far the page has to scroll on; 0 when the box is clear.
 */
export function noteUnderKeyboard(
	boxTop: number,
	boxHeight: number,
	keyboardTop: number,
): number {
	return Math.max(0, Math.ceil(boxTop + boxHeight + NOTE_CLEAR - keyboardTop));
}
