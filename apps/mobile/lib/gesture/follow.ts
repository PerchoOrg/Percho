/**
 * How a place block looks when its card is `distance` places from the front
 * (phase476): `0` in front, `0.5` halfway to the next turn, negative on the
 * other side. Pure, and a worklet — `FollowingBlock` runs it on the UI thread
 * every frame of a drag.
 */

/** How far a block slides as its card moves one place, in points. */
export const FOLLOW_SLIDE = 28;
/**
 * Gone once its card is this far from the front, so two blocks never sit
 * fully on top of each other mid-drag.
 */
export const FOLLOW_GONE_AT = 0.6;

export function followLook(distance: number): {
	opacity: number;
	translateX: number;
} {
	"worklet";
	return {
		opacity: Math.max(0, 1 - Math.abs(distance) / FOLLOW_GONE_AT),
		translateX: -distance * FOLLOW_SLIDE,
	};
}
