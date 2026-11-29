/**
 * One card's place block, shown as much as its card is in front (phase476).
 *
 * The feed stacks the block of the card in front with those of its
 * neighbours; each reads the deck's live position (`PagerHandle.position`)
 * and fades and slides with its card — so the place line, Map and figures
 * move with the drag and land with the card, instead of changing a beat after
 * the turn has settled.
 *
 * The block of the card in front holds the space; the others lie over it and
 * take no touches.
 */
import { type ReactNode, useLayoutEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	useSharedValue,
} from "react-native-reanimated";
import { followLook } from "../../lib/gesture/follow";

export function FollowingBlock({
	index,
	position,
	inFront,
	children,
}: {
	/** Its card's index in the deck. */
	index: number;
	position: SharedValue<number> | null;
	/** The card in front as React last drew it: holds the space, takes touches. */
	inFront: boolean;
	children: ReactNode;
}) {
	/*
	 * The index travels to the UI thread the way the stack's own cursor does:
	 * written in a layout effect, in the commit that changed it. When a hidden
	 * card leaves, every card after it moves down one in `items` and the stack
	 * moves its offset in that same commit — read from props, the index would
	 * arrive a frame before the offset and the block would blink.
	 */
	const at = useSharedValue(index);
	useLayoutEffect(() => {
		at.value = index;
	}, [index, at]);
	const style = useAnimatedStyle(() => {
		if (position === null)
			return { opacity: 1, transform: [{ translateX: 0 }] };
		const look = followLook(position.value - at.value);
		return {
			opacity: look.opacity,
			transform: [{ translateX: look.translateX }],
		};
	});
	return (
		<Animated.View
			pointerEvents={inFront ? "box-none" : "none"}
			style={[inFront ? null : StyleSheet.absoluteFill, style]}
		>
			{children}
		</Animated.View>
	);
}
