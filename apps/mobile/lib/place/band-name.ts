/**
 * The size a place's name is set at on its page's band (phase1111).
 *
 * The name had the band's row to share with the city and Map, so a word wider
 * than what was left was cut in two ("Watersid / e" — owner, 2026-12-21:
 * 「重新设计这一块 同一个名字尽量不换行」). It has its own line now: its own
 * size when it fits; a smaller size, down to `BAND_NAME_MIN`, to stay on one
 * line; and only past that, two lines at the smallest, broken between words
 * (`/demos/place-name-band-v1`).
 *
 * PURE: no react imports.
 */

/** The band's name at its own size (`textStyles.title1`). */
export const BAND_NAME_SIZE = 32;
/** Smaller than this the name stops reading as the page's name. */
export const BAND_NAME_MIN = 26;

export interface BandNameFit {
	size: number;
	/** Two lines, at `BAND_NAME_MIN`: it does not fit on one at any size allowed. */
	wrap: boolean;
}

/**
 * `width` is the name on one line at `BAND_NAME_SIZE`; `room` is the band's
 * line.
 */
export function bandNameFit(width: number, room: number): BandNameFit {
	if (width <= room) return { size: BAND_NAME_SIZE, wrap: false };
	const size = Math.max(
		BAND_NAME_MIN,
		Math.floor((BAND_NAME_SIZE * room) / width),
	);
	return { size, wrap: (width * size) / BAND_NAME_SIZE > room };
}
