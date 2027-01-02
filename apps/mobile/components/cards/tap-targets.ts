/**
 * The ids a card's controls write into `tapSlot` on touch start; the feed
 * reads the slot at release and routes the tap (a Pressable inside the pan
 * gesture never fires — RNGH #3172). They lived in `ListingFace.tsx` until
 * that face was removed (phase1028).
 */

/** The bookmark disc's target id. */
export const SAVE_TAP_TARGET = "save";
/** The FMLS notice's DMCA link. */
export const FMLS_DMCA_TAP_TARGET = "fmls-dmca";
/** The two buttons on the card of a place with no film (`TourButtons`, phase1554). */
export const ASK_TOUR_TAP_TARGET = "ask-tour";
export const MAKE_TOUR_TAP_TARGET = "make-tour";
/** The film's subtitles, on or off (`SubtitlesDisc`, phase1607). */
export const SUBTITLES_TAP_TARGET = "subtitles";
/** The film stopped, or let go on (`PauseDisc`, phase1687). */
export const PAUSE_TAP_TARGET = "pause";
/** The explore link's target id. */
export const EXPLORE_TAP_TARGET = "explore";
