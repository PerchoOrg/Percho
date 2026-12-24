/**
 * An edge for what Android draws without one.
 *
 * iOS gives a surface its edge with `shadow*`, which Android ignores. Where
 * the shadow is the point — a thing floating over a map or a page — the style
 * itself carries `elevation` beside its shadow, as `ViewSwitch` and the feed's
 * card always have: iOS ignores that in turn.
 *
 * This file is for the other case: a white field on the white page, which on
 * Android has nothing to say where it is. It gets the page's hairline. On iOS
 * the object is empty, so the styles that spread it are the ones they were.
 */
import { Platform, StyleSheet } from "react-native";
import { colors } from "../theme/tokens";

export const androidHairline: { borderWidth?: number; borderColor?: string } =
	Platform.OS === "android"
		? { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }
		: {};

/**
 * For a floating surface whose ground is see-through glass: Android draws an
 * elevated view's shadow under ALL of it, and it shows through the glass as a
 * grey cast. There the ground is the solid white, with the lift.
 */
export function androidLift(elevation: number): {
	backgroundColor?: string;
	elevation?: number;
} {
	return Platform.OS === "android"
		? { backgroundColor: colors.surface, elevation }
		: {};
}
