/**
 * The card's drawer (phase1326): a place's Explore page inside its feed card.
 *
 * The film lies on the page and stops short of the card's foot, so the page's
 * own top shows under it — a strip with a bar in its middle (owner,
 * 2026-12-26: 「露出一中间是横杠的那一部分 … 并且应该允许 click to expand」, pick
 * 1 off `/demos/swipe-up-explore-v6`). A swipe up, or a tap on the strip,
 * draws the film's lower edge up and the page is there; the card's frame keeps
 * its width and its foot, and a swipe sideways turns the whole card.
 *
 * One number says where the buyer is, `s`, in points of finger travel:
 *
 *     0                 shut: the film and the strip
 *     0 … reach         the film's lower edge going up with the finger
 *     reach             open, in the frame the card always had
 *     … reach + rise    the frame grows up over the name and figures
 *     … max             the page scrolls inside it
 *
 * React-native-free and `"worklet"` throughout: the gesture and the cards read
 * these on the UI thread, the tests call them as they are.
 */

/** What shows of the page under the film while it is shut. */
export const DRAWER_STRIP = 18;
/** The film's share of the card while the page is open, and its bounds. */
const LOW_SHARE = 0.4;
const LOW_MIN = 160;
const LOW_MAX = 230;

export interface DrawerShape {
	/** The film's height while shut. */
	film: number;
	/** And while open. */
	low: number;
	/** Finger travel from shut to open. */
	reach: number;
	/** How far the frame may grow upwards. */
	rise: number;
}

export function drawerShape(cardHeight: number, rise: number): DrawerShape {
	const film = Math.max(0, cardHeight - DRAWER_STRIP);
	const low = Math.min(
		film,
		Math.max(LOW_MIN, Math.min(cardHeight * LOW_SHARE, LOW_MAX)),
	);
	return { film, low, reach: film - low, rise: Math.max(0, rise) };
}

/**
 * How far `s` may go with a page `content` high. A page that fits under the
 * film as it is opened neither grows the frame nor scrolls.
 */
export function drawerEnd(
	shape: DrawerShape,
	cardHeight: number,
	content: number,
): number {
	const over = content - (cardHeight - shape.low);
	if (over <= 0) return shape.reach;
	return shape.reach + shape.rise + Math.max(0, over - shape.rise);
}

/** The film's lower edge, from the card's top. */
export function filmEdge(s: number, shape: DrawerShape): number {
	"worklet";
	return shape.film - Math.min(Math.max(s, 0), shape.reach);
}

/**
 * How much the frame has grown. A page turn puts it back on the way
 * (`turning`, 0 … 1): the next card's page opens at its own top.
 */
export function frameRise(
	s: number,
	shape: DrawerShape,
	turning: number,
): number {
	"worklet";
	const grown = Math.min(Math.max(s - shape.reach, 0), shape.rise);
	return grown * (1 - Math.min(1, Math.abs(turning)));
}

/** A touch this close to a resting place began at it. */
const AT = 2;

/** `s` with the finger `by` points above where it took hold, at `from`. */
export function drawerPull(
	from: number,
	by: number,
	reach: number,
	max: number,
): number {
	"worklet";
	const raw = from + by;
	// Scrolled down to the page's top: it gives, and does not shut — that
	// takes a pull that begins there.
	if (from > reach + AT && raw < reach) return reach + (raw - reach) * 0.35;
	// Shut already.
	if (raw < 0) return raw * 0.22;
	// The end of the page is the end (owner: 「翻到底不应该接下一个」).
	if (raw > max) return max + Math.min(70, (raw - max) * 0.32);
	return raw;
}

/** Where a released drawer goes. */
export type DrawerRest = "shut" | "open" | "end" | "coast";

/** Points a second that count as a flick. */
const FLICK = 300;

/** `velocity` is up-positive, points a second. */
export function drawerRest(
	from: number,
	s: number,
	velocity: number,
	reach: number,
	max: number,
): DrawerRest {
	"worklet";
	if (s > max) return "end";
	if (s >= reach) return "coast";
	if (from > reach + AT) return "open";
	if (from >= reach - AT) {
		return velocity < -FLICK || reach - s > reach * 0.2 ? "shut" : "open";
	}
	return velocity > FLICK || (s > reach * 0.24 && velocity > -200)
		? "open"
		: "shut";
}
