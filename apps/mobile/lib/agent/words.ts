/**
 * What an agent's film is called on screen (phase426).
 *
 * Owner 2026-11-28: 「给make a film换个名字？」. "Neighborhood Spotlight" is
 * the format agents already post under — a short piece on one neighbourhood
 * — so it reads as their marketing, not as a production they must shoot.
 * Every screen takes the word from here: renaming it is this file.
 */
export const SPOTLIGHT = {
	one: "Spotlight",
	full: "Neighborhood Spotlight",
	section: "MY SPOTLIGHTS",
	create: "New spotlight",
	ask: "Make my spotlight",
} as const;

/**
 * What sending material agrees to. It was a box to tick before the library
 * opened (phase426); since phase434 it is this line beside the button that
 * sends — choosing the place, or adding to a Spotlight.
 */
export const CONSENT =
	"By continuing you confirm you took these or have the right to use them, and that they are not MLS listing photos.";
